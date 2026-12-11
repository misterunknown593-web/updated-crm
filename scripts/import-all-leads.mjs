// All Leads CSV → Contact upsert (phone unique) + requirement followup notes.
// Status map: sheet ke 18 raw statuses → app statuses (5 naye: Sample shown, Not responding,
// Call not connected, Dealer, Visit done — lib/constants.ts mein bhi add kiye hain).
import { PrismaClient } from "@prisma/client";
import fs from "fs";

const prisma = new PrismaClient();
const RAW = fs.readFileSync("/home/z/my-project/download/telecrm-lead-data/all-leads.csv", "utf-8");

// Quote-aware CSV parse — quoted fields mein embedded commas + NEWLINES handle karta hai.
// (simple split("\n") multiline quoted fields ko tod deta tha → malformed contacts)
function parseCsv(text) {
  const records = [];
  let row = [], cur = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cur += '"'; i++; }
        else inQ = false;
      } else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ",") { row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cur); cur = "";
      if (row.length > 1 || row[0] !== "") records.push(row); // skip blank lines
      row = [];
    } else cur += ch;
  }
  if (cur !== "" || row.length) { row.push(cur); records.push(row); }
  return records;
}

const records = parseCsv(RAW);
const header = records[0].map((h) => h.trim());
const rows = records.slice(1).map((cells) => {
  const o = {};
  header.forEach((h, i) => (o[h] = cells[i] ?? ""));
  return o;
});

const STATUS_MAP = {
  "Fresh": "Fresh AI",
  "Follow Up": "Follow up",
  "POTENTIAL": "Potential",
  "Plans to Visit": "Plant to visit",
  "Price Quoted": "Quotation",
  "P.I Sent": "Quotation",
  "Negotiation": "Quotation",
  "Loan processing": "Loan process",
  "Order Placed": "Order placed",
  "Order Delivered": "Order placed",
  "Payment Received": "Order placed",
  "Lost": "Lost",
  "Long term planning": "Long term planning",
  "Sample Shown": "Sample shown",
  "Not responding call again": "Not responding",
  "Call Not Connected": "Call not connected",
  "Dealer": "Dealer",
  "Visit Done": "Visit done",
};

const members = await prisma.teamMember.findMany();
const memberByName = new Map(members.map((m) => [m.name.trim().toLowerCase(), m]));

const existing = await prisma.contact.findMany({ select: { id: true, phone: true } });
const byPhone = new Map(existing.map((c) => [c.phone, c]));

let created = 0, updated = 0, spamSkipped = 0, statusUnmapped = new Map();
const notesToCreate = [];
const CHUNK = 400;

for (const r of rows) {
  if (r.spam === "1") { spamSkipped++; continue; }
  // phone RAW format mein store karo (existing DB rows "+91…" se match hon) — sirf sanity check
  r.phone = String(r.phone || "").trim();
  const digits = r.phone.replace(/\D/g, "");
  if (!digits || digits.length < 10) { spamSkipped++; continue; } // malformed/blank phone → skip
  const status = STATUS_MAP[r.status_raw] || "Follow up";
  if (!STATUS_MAP[r.status_raw]) statusUnmapped.set(r.status_raw, (statusUnmapped.get(r.status_raw) || 0) + 1);
  const assignee = memberByName.get((r.assignee || "").trim().toLowerCase());
  const createdAt = r.created_on && !isNaN(Date.parse(r.created_on)) ? new Date(r.created_on) : undefined;
  const email = r.email ? r.email.slice(0, 160) : null;
  const data = {
    name: r.name.slice(0, 120),
    company: r.company || null,
    email,
    status,
    source: r.source_indiamart ? "IndiaMart" : r.source_campaign ? "Facebook" : "TeleCRM",
    saved: false,
    assigneeId: assignee ? assignee.id : null,
    ...(createdAt ? { createdAt, updatedAt: createdAt } : {}),
  };
  const hit = byPhone.get(r.phone);
  if (hit) {
    await prisma.contact.update({ where: { id: hit.id }, data });
    updated++;
  } else {
    const c = await prisma.contact.create({ data: { ...data, phone: r.phone } });
    byPhone.set(r.phone, c);
    created++;
  }
  // requirement note (naye leads ke liye; existing 47 ke paas already timeline hai)
  if ((r.requirement || r.product) && !hit) {
    const txt = [r.requirement, r.product && `Product: ${r.product}`].filter(Boolean).join(" | ").slice(0, 900);
    if (txt) notesToCreate.push({ note: `Requirement: ${txt}`, mode: "Note", contactId: byPhone.get(r.phone).id });
  }
  if (notesToCreate.length >= CHUNK) {
    await prisma.followUp.createMany({ data: notesToCreate.splice(0) });
  }
}
if (notesToCreate.length) await prisma.followUp.createMany({ data: notesToCreate });

console.log(`all-leads import: created ${created} | updated ${updated} | spam skipped ${spamSkipped}`);
if (statusUnmapped.size) console.log("UNMAPPED statuses:", JSON.stringify([...statusUnmapped]));
const byStatus = await prisma.contact.groupBy({ by: ["status"], _count: true });
console.log("byStatus:", JSON.stringify(Object.fromEntries(byStatus.map((s) => [s.status, s._count]))));
const bySource = await prisma.contact.groupBy({ by: ["source"], _count: true });
console.log("bySource:", JSON.stringify(Object.fromEntries(bySource.map((s) => [s.source, s._count]))));
const byAssignee = await prisma.contact.groupBy({ by: ["assigneeId"], _count: true });
console.log("contacts total:", await prisma.contact.count(), "| followups:", await prisma.followUp.count(), "| assigned groups:", byAssignee.length);
await prisma.$disconnect();

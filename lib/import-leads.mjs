import { normalizePhone } from "./phone.mjs";
const STATUS_MAP = {
  Fresh: "Fresh AI",
  "Follow Up": "Follow up",
  POTENTIAL: "Potential",
  "Plans to Visit": "Plant to visit",
  "Price Quoted": "Quotation",
  "P.I Sent": "Quotation",
  Negotiation: "Quotation",
  "Loan processing": "Loan process",
  "Order Placed": "Order placed",
  "Order Delivered": "Order placed",
  "Payment Received": "Order placed",
  Lost: "Lost",
  "Long term planning": "Long term planning",
  "Sample Shown": "Sample shown",
  "Not responding call again": "Not responding",
  "Call Not Connected": "Call not connected",
  Dealer: "Dealer",
  "Visit Done": "Visit done",
};
export function parseCsv(text) {
  const records = [];
  let row = [],
    field = "",
    quoted = false,
    closed = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else field += ch;
    } else if (ch === '"' && !field && !closed) quoted = true;
    else if (ch === "," || ch === "\r" || ch === "\n") {
      row.push(field);
      field = "";
      closed = false;
      if (ch !== ",") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        if (row.some(Boolean)) records.push(row);
        row = [];
      }
    } else {
      if (closed || ch === '"') throw new Error("Malformed CSV quoting");
      field += ch;
    }
  }
  if (quoted) throw new Error("Unterminated CSV quoted field");
  if (field || row.length || closed) {
    row.push(field);
    records.push(row);
  }
  if (!records.length) throw new Error("CSV is empty");
  const header = records.shift().map((h) => h.trim());
  if (
    !header.includes("phone") ||
    !header.includes("name") ||
    new Set(header).size !== header.length
  )
    throw new Error("CSV requires unique name and phone headers");
  return records.map((cells, i) => {
    if (cells.length !== header.length)
      throw new Error(`CSV row ${i + 2} has the wrong column count`);
    return Object.fromEntries(header.map((h, j) => [h, cells[j]]));
  });
}
export async function importLeads(
  prisma,
  rows,
  { dryRun = true, failAfterContact = false } = {},
) {
  const summary = { created: 0, existing: 0, skipped: 0 };
  // Validate every row before writing. Unknown statuses are not silently turned into follow-ups.
  const prepared = rows
    .filter((r) => r.spam !== "1")
    .map((r, index) => {
      if (!r.name?.trim()) throw new Error(`Row ${index + 2}: name required`);
      const phone = normalizePhone(r.phone);
      if (r.status_raw && !STATUS_MAP[r.status_raw])
        throw new Error(`Row ${index + 2}: unmapped status ${r.status_raw}`);
      return { r, phone };
    });
  summary.skipped = rows.length - prepared.length;
  const seen = new Set();
  for (const { r, phone } of prepared) {
    if (seen.has(phone)) {
      summary.existing++;
      continue;
    }
    seen.add(phone);
    const result = await prisma.$transaction(async (tx) => {
      // Create-only merge policy: never rewind CRM status, saved state, timestamps or ownership.
      const hit = await tx.contact.findUnique({ where: { phone } });
      if (hit) return "existing";
      if (dryRun) return "created";
      const assignee = r.assignee
        ? await tx.teamMember.findFirst({
            where: { name: r.assignee.trim(), active: true },
          })
        : null;
      const contact = await tx.contact.create({
        data: {
          name: r.name.trim().slice(0, 120),
          phone,
          originalPhone: r.phone,
          company: r.company || null,
          email: r.email || null,
          status: STATUS_MAP[r.status_raw] || "Fresh AI",
          source: r.source_indiamart
            ? "IndiaMart"
            : r.source_campaign
              ? "Facebook"
              : "TeleCRM",
          assigneeId: assignee?.id,
        },
      });
      if (failAfterContact) throw new Error("Injected import failure");
      const note = [r.requirement, r.product && `Product: ${r.product}`]
        .filter(Boolean)
        .join(" | ");
      if (note)
        await tx.followUp.create({
          data: {
            contactId: contact.id,
            note: `Requirement: ${note.slice(0, 4000)}`,
            mode: "Note",
          },
        });
      return "created";
    });
    summary[result]++;
  }
  return summary;
}

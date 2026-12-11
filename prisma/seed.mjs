import { PrismaClient } from "@prisma/client";
import { scryptSync, createHash } from "crypto";

const prisma = new PrismaClient();

const hashPassword = (pw) => scryptSync(pw, "arceus-crm-demo-salt", 64).toString("hex");

// Arceus India live workspace team (from TeleCRM users list) — these users own ALL leads
const TEAM = [
  { name: "Rohit Thonge", email: "arceusindia@gmail.com", role: "MANAGER", password: "birbal123", active: true, note: "Active - workspace admin (arceusindia@gmail.com / birbal123)" },
  { name: "Manoj Jadhav", email: "mijadhav043@gmail.com", role: "CALLER", password: "Arceus@123", active: true, note: null },
  { name: "Ajay Patil", email: "ajay.arceusindia@gmail.com", role: "CALLER", password: "Arceus@123", active: true, note: null },
  { name: "Pooja Mahadik", email: "daimyopack@gmail.com", role: "CALLER", password: "Arceus@123", active: true, note: null },
  { name: "Banesh Jathar", email: "banesharceusindia@gmail.com", role: "CALLER", password: "Arceus@123", active: true, note: null },
  { name: "Swapnil Desai", email: "swapnil9696.arceusindia@gmail.com", role: "CALLER", password: "Arceus@123", active: true, note: null },
  { name: "Anil Bomma", email: "anilarceusindia@gmail.com", role: "CALLER", password: "Arceus@123", active: true, note: null },
  { name: "Paritosh", email: "paritosharceusindia@gmail.com", role: "CALLER", password: "Arceus@123", active: true, note: null },
  { name: "Sandeep Meenkere", email: "sandeep.arceusindia@gmail.com", role: "CALLER", password: "Arceus@123", active: true, note: null },
  { name: "Yash Vannam", email: "yash.arceusindia@gmail.com", role: "CALLER", password: "Arceus@123", active: true, note: null },
  { name: "Prathmesh Thankur", email: "prathmesh.thankur@arceus.local", role: "CALLER", password: null, active: false, note: "INACTIVE placeholder - set password when he joins" },
];

// WhatsApp Business default label names
const LABELS = [
  { name: "New customer", color: "#3498db" },
  { name: "New order", color: "#27ae60" },
  { name: "Pending payment", color: "#e74c3c" },
  { name: "Paid", color: "#16a085" },
  { name: "Order complete", color: "#8e44ad" },
  { name: "Fulfilled", color: "#f39c12" },
  { name: "Returned", color: "#7f8c8d" },
];

// Groups (like WhatsApp broadcast lists)
const GROUPS = ["Dealer Network", "Mumbai Buyers", "Pune Buyers", "Festival Blast"];

const TEMPLATES = [
  {
    name: "Welcome Message",
    category: "Onboarding",
    body: "Hello {{name}}, welcome to Arceus India! 🙏 Thank you for your interest in our machinery. Our team will contact you shortly. Reply here for any question.",
  },
  {
    name: "Price Follow-up",
    category: "Sales",
    body: "Hi {{name}}, sharing the latest price list you asked for. If the quotation for {{company}} looks good, we can move ahead with dispatch this week.",
  },
  {
    name: "Payment Reminder",
    category: "Billing",
    body: "Dear {{name}}, a gentle reminder for the pending payment. Please ignore if already paid. — Arceus India Accounts",
  },
  {
    name: "Festival Offer",
    category: "Marketing",
    body: "🪔 Hello {{name}}! This festive season get flat 10% off on ribbon blenders & pouch packing machines. Offer valid till stock lasts. Reply YES for details.",
  },
];

// name, phone, company, email, status, source, saved, labels, group, messagedRecently
const CONTACTS = [
  ["Rajesh Sharma", "919812345601", "Sharma Agro Works", "rajesh@sharmaagro.in", "Fresh AI", "Website", true, ["New customer"], 0, false],
  ["Priya Patel", "919812345602", "Patel Packaging Pvt Ltd", "priya@patelpack.in", "Google AI", "WhatsApp", true, ["New customer"], 1, false],
  ["Amit Verma", "919812345603", "Verma Traders", "amit.verma@gmail.com", "Fresh AI", "Facebook", false, ["New customer"], 2, false],
  ["Sunita Desai", "919812345604", "Desai Food Products", "sunita@desaifoods.com", "Plant to visit", "Referral", true, ["New customer"], 3, false],
  ["Karan Malhotra", "919812345605", "Malhotra Mills", "karan@malhotramills.in", "Potential", "Google Ads", false, ["New customer"], 0, false],
  ["Deepika Iyer", "919812345606", "Iyer Spices", "deepika@iyerspices.com", "Fresh AI", "Website", true, ["New customer", "New order"], 1, false],
  ["Rohit Chauhan", "919812345607", "Chauhan Agrotech", "rohit@chauhanagro.in", "Google AI", "Walk-in", false, ["New customer"], null, false],
  ["Meera Nair", "919812345608", "Nair Masala Works", "meera@nairmasala.in", "Fresh AI", "WhatsApp", true, ["New customer"], 2, false],
  ["Vikas Yadav", "919812345609", "Yadav Dal Mill", "vikas@yadavdal.in", "Plant to visit", "Facebook", false, ["New customer"], 3, false],
  ["Anjali Gupta", "919812345610", "Gupta Enterprises", "anjali@guptaent.in", "Potential", "Website", true, ["New customer"], 0, true],
  ["Sachin Jadhav", "919812345611", "Jadhav Pouch Supply", "sachin@jadavpouch.in", "Fresh AI", "Google Ads", false, ["New customer"], 1, false],
  ["Neha Kulkarni", "919812345612", "Kulkarni Foods", "neha@kulkarnifoods.in", "Google AI", "Referral", true, ["New customer"], 2, false],
  ["Arjun Reddy", "919812345613", "Reddy Processing Unit", "arjun@reddypro.com", "Fresh AI", "WhatsApp", false, ["New customer"], null, false],
  ["Kavita Joshi", "919812345614", "Joshi Snacks", "kavita@joshisnacks.in", "Plant to visit", "Website", true, ["New customer"], 3, false],
  ["Manish Tiwari", "919812345615", "Tiwari Agro Exports", "manish@tiwariexports.in", "Potential", "Google Ads", false, ["New customer"], 0, false],
  ["Pooja Shetty", "919812345616", "Shetty Coconut Works", "pooja@shettycoconut.in", "Fresh AI", "WhatsApp", true, ["New customer", "New order"], 1, false],
  ["Nikhil Bhatia", "919812345617", "Bhatia Machinery Hub", "nikhil@bhatiamach.in", "Google AI", "Facebook", false, ["New customer"], 2, false],
  ["Swati Pandey", "919812345618", "Pandey Agro Suppliers", "swati@pandeyagro.in", "Fresh AI", "Website", false, ["New customer"], null, false],
  ["Harish Mehta", "919812345619", "Mehta Packaging", "harish@mehtapack.in", "Follow up", "Referral", true, ["New order"], 3, false],
  ["Divya Rao", "919812345620", "Rao Food Machinery", "divya@raofm.in", "Follow up", "Website", true, ["New order"], 0, false],
  ["Ajay Singh", "919812345621", "Singh Agro Industries", "ajay@singhagro.in", "Follow up", "WhatsApp", false, ["New order"], 1, false],
  ["Ritu Bansal", "919812345622", "Bansal Foods", "ritu@bansalfoods.in", "Follow up", "Google Ads", true, ["New order"], 2, false],
  ["Suresh Naik", "919812345623", "Naik Processing Works", "suresh@naikworks.in", "Follow up", "Walk-in", false, ["New order"], 3, false],
  ["Preeti Chopra", "919812345624", "Chopra Packaging Co", "preeti@choprapack.in", "Follow up", "Website", true, ["New order"], null, false],
  ["Gaurav Joshi", "919812345625", "Joshi Machine Tools", "gaurav@joshitools.in", "Follow up", "Facebook", false, ["New order"], 0, true],
  ["Shweta Dixit", "919812345626", "Dixit Agro Products", "shweta@dixitagro.in", "Follow up", "WhatsApp", true, ["New order"], 1, false],
  ["Ramesh Gowda", "919812345627", "Gowda Spice Mills", "ramesh@gowdamills.in", "Follow up", "Referral", false, ["New order"], 2, false],
  ["Anita Rathi", "919812345628", "Rathi Packaging House", "anita@rathipack.in", "Follow up", "Website", true, ["New order", "Pending payment"], 3, false],
  ["Vivek Anand", "919812345629", "Anand Food Tech", "vivek@anandfoodtech.in", "Follow up", "Google Ads", false, ["New order"], 0, false],
  ["Jyoti Saxena", "919812345630", "Saxena Agrochem", "jyoti@saxenaagro.in", "Follow up", "WhatsApp", true, ["New order"], 1, true],
  ["Mohit Khanna", "919812345631", "Khanna Dal Packers", "mohit@khannadal.in", "Follow up", "Facebook", false, ["New order"], 2, false],
  ["Lata Menon", "919812345632", "Menon Food Works", "lata@menonfoods.in", "Follow up", "Website", true, ["New order"], 3, false],
  ["Prakash Jain", "919812345633", "Jain Machinery Mart", "prakash@jainmach.in", "Quotation", "Referral", true, ["New order", "Pending payment"], 0, false],
  ["Rekha Pillai", "919812345634", "Pillai Agro Foods", "rekha@pillaifoods.in", "Quotation", "Website", true, ["New order"], 1, false],
  ["Dinesh Rathod", "919812345635", "Rathod Packaging", "dinesh@rathodpack.in", "Loan process", "WhatsApp", false, ["New order"], 2, false],
  ["Sarita Bhosale", "919812345636", "Bhosale Agro Units", "sarita@bhosaleagro.in", "Quotation", "Google Ads", true, ["New order", "Pending payment"], 3, false],
  ["Aakash Chopra", "919812345637", "Chopra Agro Exports", "aakash@chopraexports.in", "Quotation", "Website", false, ["New order"], 0, false],
  ["Pankaj Dubey", "919812345638", "Dubey Food Systems", "pankaj@dubeyfoods.in", "Loan process", "Referral", true, ["New order"], 1, false],
  ["Vaishali Shah", "919812345639", "Shah Packaging Solutions", "vaishali@shahpack.in", "Quotation", "WhatsApp", true, ["New order"], 2, false],
  ["Yogesh Patil", "919812345640", "Patil Agro Machinery", "yogesh@patilagro.in", "Quotation", "Facebook", false, ["New order"], null, true],
  ["Sneha Kothari", "919812345641", "Kothari Foods Pvt Ltd", "sneha@kotharifoods.in", "Loan process", "Website", false, ["New order"], 3, false],
  ["Imran Sheikh", "919812345642", "Sheikh Processing Co", "imran@sheikhpro.in", "Quotation", "Google Ads", true, ["New order"], 0, false],
  ["Tarun Sethi", "919812345643", "Sethi Agro Traders", "tarun@sethiagro.in", "Order placed", "Referral", true, ["Paid", "Order complete"], 1, false],
  ["Bhavna Shah", "919812345644", "Shah Masala Co", "bhavna@shahmasala.in", "Order placed", "Website", true, ["Paid"], 2, false],
  ["Chirag Amin", "919812345645", "Amin Packaging Works", "chirag@aminpack.in", "Long term planning", "WhatsApp", true, ["Paid", "Order complete"], 3, false],
  ["Nisha Agarwal", "919812345646", "Agarwal Food Industries", "nisha@agarwalfi.in", "Order placed", "Website", true, ["Paid"], 0, false],
  ["Sameer Khan", "919812345647", "Khan Agro Exports", "sameer@khanexports.in", "Order placed", "Google Ads", false, ["Order complete"], 1, false],
  ["Priyanka Raut", "919812345648", "Raut Food Machines", "priyanka@rautfm.in", "Long term planning", "Referral", true, ["Paid", "Pending payment"], 2, false],
  ["Rakesh Yadav", "919812345649", "Yadav Pouch Systems", "rakesh@yadavpouch.in", "Order placed", "WhatsApp", true, ["Order complete"], 3, false],
  ["Aditi Kelkar", "919812345650", "Kelkar Agro Works", "aditi@kelkaragro.in", "Order placed", "Website", true, ["Paid", "Fulfilled"], null, false],
  ["Sanjay Pawar", "919812345651", "Pawar Processing Mills", "sanjay@pawarmills.in", "Long term planning", "Walk-in", false, ["Fulfilled"], 0, false],
  ["Minal Deshpande", "919812345652", "Deshpande Foods", "minal@deshpandefoods.in", "Order placed", "Referral", true, ["Paid", "Order complete"], 1, false],
  ["Farhan Ali", "919812345653", "Ali Agro Supplies", "farhan@aliagro.in", "Order placed", "Facebook", false, ["Fulfilled"], 2, false],
  ["Vijay Kambli", "919812345654", "Kambli Agro Units", "vijay@kambliagro.in", "Lost", "Website", false, ["Returned"], 3, false],
  ["Shilpa Rao", "919812345655", "Rao Packaging Units", "shilpa@raopackunits.in", "Lost", "Facebook", false, ["Returned"], 0, false],
  ["Naveen Kumar", "919812345656", "Kumar Food Machines", "naveen@kumarfm.in", "Lost", "Google Ads", false, [], 1, false],
  ["Ruchi Agnihotri", "919812345657", "Agnihotri Agro", "ruchi@agnihotriagro.in", "Lost", "WhatsApp", false, [], 2, false],
  ["Alok Mishra", "919812345658", "Mishra Machinery Co", "alok@mishramach.in", "Lost", "Website", false, [], null, false],
  ["Gehna Trivedi", "919812345659", "Trivedi Agro Foods", "gehna@trivedifoods.in", "Lost", "Referral", false, [], 3, false],
  ["Zaid Qureshi", "919812345660", "Qureshi Packaging", "zaid@qureshipack.in", "Lost", "Walk-in", false, [], 0, false],
];

async function seed() {
  // DATA PROTECTION — real imported data (TeleCRM 47 + All Leads 15.5k + followups)
  // ko demo reseed se bachao. Populated DB pe seed sirf --force ke saath hi wipe karta hai.
  const force = process.argv.includes("--force");
  const existing = await prisma.contact.count();
  if (existing > 0 && !force) {
    console.log(
      `Seed SKIPPED — DB already has ${existing} contacts. ` +
        "Real imported data protect ho raha hai. Explicit demo reset ke liye: node prisma/seed.mjs --force"
    );
    return;
  }
  if (force) console.log("--force given: existing data wipe + demo seed…");

  await prisma.followUp.deleteMany();
  await prisma.message.deleteMany();
  await prisma.campaign.deleteMany();
  // scrape jobs/history yahan wipe nahi hote — admin ki scrape history demo reset
  // se nahi udni chahiye (aur parallel tests ka interference bhi avoid hota hai)
  await prisma.contact.deleteMany();
  await prisma.label.deleteMany();
  await prisma.group.deleteMany();
  await prisma.template.deleteMany();
  await prisma.teamMember.deleteMany();

  const labels = {};
  for (const l of LABELS) {
    labels[l.name] = await prisma.label.create({ data: l });
  }

  const groups = [];
  for (const g of GROUPS) {
    groups.push(await prisma.group.create({ data: { name: g } }));
  }

  for (const t of TEMPLATES) {
    await prisma.template.create({ data: t });
  }

  // Team members (MANAGER + CALLERs) — leads sirf inhi users ke paas jaati hai
  const team = {};
  for (const m of TEAM) {
    team[m.email] = await prisma.teamMember.create({
      data: {
        name: m.name,
        email: m.email,
        role: m.role,
        passwordHash: m.password ? hashPassword(m.password) : null,
        active: m.active,
        note: m.note,
      },
    });
  }
  // sirf active callers ko leads assign hongi (manager Rohit Thonge bhi leads handle karte hain)
  const activeMembers = TEAM.filter((m) => m.active).map((m) => team[m.email]);

  const now = Date.now();
  const DAY = 24 * 60 * 60 * 1000;
  const createdContacts = [];
  for (const [name, phone, company, email, status, source, saved, labelNames, groupIdx, recently] of CONTACTS) {
    const daysAgo = 1 + Math.floor(Math.random() * 170); // added 1..170 days ago
    const assignee = activeMembers[createdContacts.length % activeMembers.length];
    const contact = await prisma.contact.create({
      data: {
        name,
        phone,
        company,
        email,
        status,
        source,
        saved,
        assigneeId: assignee.id,
        createdAt: new Date(now - daysAgo * DAY),
        lastMessagedAt: recently ? new Date(now - (Math.floor(Math.random() * 5) + 1) * DAY) : null,
        groupId: groupIdx === null ? null : groups[groupIdx].id,
        labels: { connect: labelNames.map((n) => ({ id: labels[n].id })) },
      },
    });
    createdContacts.push(contact);
  }

  // Follow-up log — har contact ke 1-3 follow-ups, contact ke assignee (caller) ke naam se
  const FU_NOTES = {
    "Fresh AI": ["AI lead aaya — pehla call kiya, machinery details WhatsApp pe bheji.", "Website enquiry, requirement samajh raha hoon.", "Packer machine ke liye enquiry, catalogue share kiya."],
    "Google AI": ["Google AI campaign se lead, budget note kiya.", "Call back kiya — machine capacity poochi, interested hai."],
    "Plant to visit": ["Plant visit schedule hua — is Friday aayenge.", "Factory tour done, ribbon blender pasand aaya, ab rate discuss karenge."],
    Potential: ["Interested, budget 2-3 lakh range mein bataya.", "Demo diya, decision agle week tak aayega."],
    "Follow up": ["Follow-up call — price negotiation chal raha hai.", "Reminder bheja, customer busy tha, shaam ko call karna hai.", "WhatsApp pe spec sheet maangi, bhej di."],
    Quotation: ["Quotation email kiya with GST + freight breakup.", "Quotation ka jawab aaya — thoda discount maang rahe hain."],
    "Loan process": ["Bank loan file submit ki (HDFC), documents complete.", "Loan sanction letter aa gaya, advance payment agle week."],
    "Order placed": ["Order confirm — 50% advance received.", "Dispatch ho gaya, delivery tracking share ki."],
    Lost: ["Competitor se sasta mila, rate match nahi kar paye.", "Abhi budget nahi hai — next season ke liye note kiya."],
    "Long term planning": ["Next year expansion plan hai — quarterly check-in rakha.", "Festival season ke liye reminder set kiya."],
  };
  const FU_MODES = ["Call", "WhatsApp", "Call", "Visit", "Note"];
  const FU_NEXT_STATUSES = new Set(["Follow up", "Quotation", "Loan process", "Potential", "Plant to visit"]);
  let fuCount = 0;
  for (let i = 0; i < createdContacts.length; i++) {
    const c = createdContacts[i];
    const notes = FU_NOTES[c.status];
    const howMany = (i % 3) + 1; // 1..3 follow-ups per contact
    for (let k = 0; k < howMany; k++) {
      const created = new Date(Math.min(now - 12 * 60 * 60 * 1000, c.createdAt.getTime() + (k + 1) * 3 * DAY));
      const nextAt = FU_NEXT_STATUSES.has(c.status) && k === howMany - 1 ? new Date(now + ((i % 8) + 2) * DAY) : null;
      await prisma.followUp.create({
        data: {
          note: notes[(i + k) % notes.length],
          mode: FU_MODES[(i + k) % FU_MODES.length],
          createdAt: created,
          nextAt,
          contactId: c.id,
          memberId: c.assigneeId,
        },
      });
      fuCount++;
    }
  }

  // One completed demo campaign so Dashboard/Campaigns pages have history
  const demoContacts = await prisma.contact.findMany({
    where: { status: "Order placed" },
    take: 8,
    orderBy: { createdAt: "asc" },
  });
  const demoCampaign = await prisma.campaign.create({
    data: {
      name: "Diwali offer - Customers",
      message: "🪔 Hello {{name}}! Flat 10% off on all machinery this Diwali. Reply YES to grab the deal.",
      filterJson: JSON.stringify({ statuses: ["Order placed"] }),
      status: "Completed",
      total: demoContacts.length,
      sentCount: demoContacts.length,
      failedCount: 0,
      completedAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
    },
  });
  let i = 0;
  for (const c of demoContacts) {
    await prisma.message.create({
      data: {
        campaignId: demoCampaign.id,
        contactId: c.id,
        orderIndex: i++,
        status: "Sent",
        sentAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
      },
    });
  }

  // One completed demo scrape job (Google Maps scraper) — results left unimported
  // so admin can try the "Import all to Contacts" flow. Same deterministic
  // generator as scraper/maps_scraper.py demo mode.
  const scrapeQuery = "pouch packing machine in Mumbai";
  const sq = (str) => str.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const hSeed = parseInt(createHash("md5").update(scrapeQuery).digest("hex").slice(0, 12), 16);
  const DEMO_NAMES = ["Sharma Machine Works", "Om Packaging Systems", "Balaji Agro Machinery", "Deep Packaging Industries", "Kisan Agro Tech", "Metro Food Machines", "Sai Packing Solutions", "Ganesh Machinery Mart", "Pioneer Pouch Systems", "Vishwa Processing Equipments", "Star Blender Works", "Aakash Machine Tools"];
  const DEMO_AREAS = ["Andheri East", "Bhiwandi", "Thane West", "Vashi", "Kurla West", "Dombivli"];
  let demoJob = await prisma.scrapeJob.findFirst({ where: { query: scrapeQuery } });
  if (!demoJob) {
    demoJob = await prisma.scrapeJob.create({
      data: {
        query: scrapeQuery,
        maxResults: 20,
        lang: "en",
        status: "done",
        mode: "demo",
        resultCount: 12,
        importedCount: 0,
        createdAt: new Date(now - 3 * DAY),
      },
    });
    for (let d = 0; d < 12; d++) {
      const nm = DEMO_NAMES[(hSeed + d) % 12];
      await prisma.scrapeResult.create({
        data: {
          jobId: demoJob.id,
          name: `${nm} (Mumbai)`,
          category: "Packaging machinery manufacturer",
          address: `${(hSeed + d) % 120 + 1}, ${DEMO_AREAS[(hSeed + d) % 6]}, Mumbai 4000${d % 10}`,
          phone: `9198${((hSeed >> d) % 80) + 20}${String(d).padStart(2, "0")}${String((hSeed % 9000) + 1000).padStart(4, "0")}`,
          email: d % 3 === 0 ? `info@${sq(nm)}.in` : null,
          website: d % 3 !== 2 ? `https://www.${sq(nm)}.in` : null,
          rating: Math.round((3.6 + ((hSeed >> (d + 2)) % 14) / 10) * 10) / 10,
          reviews: (hSeed + d * 37) % 4800 + 12,
          lat: 19.076 + ((hSeed >> d) % 100) / 9000,
          lng: 72.8777 + ((hSeed >> (d + 1)) % 100) / 9000,
          placeId: `demo_${String(hSeed % 100000).padStart(5, "0")}_${String(d).padStart(2, "0")}`,
          googleUrl: `https://www.google.com/maps/search/${encodeURIComponent(scrapeQuery)}`,
          createdAt: new Date(now - 3 * DAY),
        },
      });
    }
  }

  const counts = {
    contacts: await prisma.contact.count(),
    team: await prisma.teamMember.count(),
    followups: await prisma.followUp.count(),
    labels: await prisma.label.count(),
    groups: await prisma.group.count(),
    templates: await prisma.template.count(),
    campaigns: await prisma.campaign.count(),
    messages: await prisma.message.count(),
    scrapeJobs: await prisma.scrapeJob.count(),
    scrapeResults: await prisma.scrapeResult.count(),
  };
  console.log("Seed done:", JSON.stringify(counts));
}

seed()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

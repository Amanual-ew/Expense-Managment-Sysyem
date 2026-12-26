/**
 * Populates the audit log with a realistic volume of synthetic entries so the
 * paginated audit page can be tested at production-like scale.
 *
 *   npx tsx scripts/seed-audit.ts          # add entries up to ~2,000 total
 *   npx tsx scripts/seed-audit.ts --force  # top up to ~2,000 even if more exist
 *
 * Deterministic (seeded PRNG) so repeat runs produce comparable distributions.
 * Existing user data is untouched; only AuditLog rows are created.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const TARGET_TOTAL = 2000;

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

// Deterministic PRNG (mulberry32).
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ACTIONS = ["CREATE", "UPDATE", "SUBMIT", "APPROVE", "REJECT", "PAY", "GENERATE", "UPLOAD", "ALLOCATE", "SCHEDULE", "COMPLETE"] as const;

const ENTITY_BY_ACTION: Record<string, string[]> = {
  CREATE: ["Expense", "Asset", "Category", "Project", "Budget", "User"],
  UPDATE: ["Expense", "Asset", "Project", "Budget", "User"],
  SUBMIT: ["Expense", "ResourceRequest"],
  APPROVE: ["Expense", "ResourceRequest"],
  REJECT: ["Expense", "ResourceRequest"],
  PAY: ["Expense", "Payment"],
  GENERATE: ["Report"],
  UPLOAD: ["Attachment"],
  ALLOCATE: ["Asset"],
  SCHEDULE: ["Maintenance"],
  COMPLETE: ["Maintenance", "Project"],
};

const DETAIL_BY_ENTITY: Record<string, (id: number, rand: () => number) => Record<string, unknown>> = {
  Expense: (id, r) => ({ title: `Field expense #${id}`, amount: Math.round(r() * 45000) / 10, etb: true }),
  Report: (id) => ({ scope: id % 2 ? "finance" : "resource", format: id % 3 ? "pdf" : "csv" }),
  Asset: (id, r) => ({ tag: `AST-${1000 + id}`, condition: r() > 0.5 ? "GOOD" : "FAIR" }),
  Payment: (id, r) => ({ reference: `PAY-${5000 + id}`, amount: Math.round(r() * 30000) / 10 }),
  ResourceRequest: (id) => ({ requestId: id, priority: id % 2 ? "HIGH" : "NORMAL" }),
  Maintenance: (id, r) => ({ assetId: id, vendor: r() > 0.5 ? "Addis Service plc" : "HiTech Workshop" }),
  Attachment: (id) => ({ expenseId: id, file: `receipt-${id}.pdf` }),
  Category: (id) => ({ name: `Category ${id}` }),
  Project: (id) => ({ code: `PRJ-${200 + id}` }),
  Budget: (id, r) => ({ fiscalYear: 2026, period: id % 12 + 1, amount: Math.round(r() * 900000) }),
  User: (id) => ({ email: `user${id}@tradeethiopia.et` }),
};

async function main() {
  const force = process.argv.includes("--force");
  const existing = await prisma.auditLog.count();
  const target = force ? TARGET_TOTAL : Math.max(existing, TARGET_TOTAL);
  const toCreate = target - existing;

  if (toCreate <= 0) {
    console.log(`Audit log already has ${existing} entries — nothing to seed.`);
    return;
  }

  const users = await prisma.user.findMany({ select: { id: true } });
  if (users.length === 0) throw new Error("No users found — run the main seed first.");

  const rand = rng(20261223);
  const now = Date.now();
  const WINDOW_MS = 45 * 24 * 60 * 60 * 1000; // spread across the last 45 days

  const rows = Array.from({ length: toCreate }, (_, i) => {
    const action = ACTIONS[Math.floor(rand() * ACTIONS.length)];
    const candidates = ENTITY_BY_ACTION[action] ?? ["System"];
    const entity = candidates[Math.floor(rand() * candidates.length)];
    const entityId = entity === "System" ? null : Math.max(1, Math.floor(rand() * 60));
    const createdAt = new Date(now - Math.floor(rand() * WINDOW_MS));
    const userId = rand() > 0.04 ? users[Math.floor(rand() * users.length)].id : null;

    return {
      userId,
      action,
      entity,
      entityId,
      details: entityId ? (DETAIL_BY_ENTITY[entity]?.(entityId, rand) ?? { id: entityId }) : { event: "system" },
      createdAt,
    };
  });

  // Chunked creates keep memory flat and avoid parameter limits.
  const CHUNK = 200;
  for (let i = 0; i < rows.length; i += CHUNK) {
    await prisma.auditLog.createMany({ data: rows.slice(i, i + CHUNK) });
  }

  const total = await prisma.auditLog.count();
  console.log(`Created ${toCreate} audit entries. Total now: ${total}.`);
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());

import { readFileSync } from "node:fs";
import { parse } from "dotenv";

// Force the .env DATABASE_URL (sandbox has a global one that would override dotenv)
const envText = readFileSync(".env", "utf8");
const parsed = parse(envText);
process.env.DATABASE_URL = parsed.DATABASE_URL;
process.env.JWT_SECRET = parsed.JWT_SECRET;

const { PrismaPg } = await import("@prisma/adapter-pg");
const { PrismaClient } = await import("../generated/prisma/client.js");

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

const users = await prisma.user.findMany({ select: { id: true, name: true, email: true, role: true, departmentId: true }, take: 20 });
console.log("Users in DB:", users.length);
for (const u of users) console.log(`  #${u.id} ${u.name} <${u.email}> — ${u.role} (dept ${u.departmentId ?? "none"})`);

const counts = await Promise.all([
  prisma.expense.count(),
  prisma.department.count(),
  prisma.asset.count(),
  prisma.budget.count(),
  prisma.project.count(),
  prisma.category.count(),
  prisma.auditLog.count(),
  prisma.notification.count(),
  prisma.maintenance.count(),
  prisma.resourceRequest.count(),
]);
console.log("\nRecord counts:");
console.log("  expenses:", counts[0]);
console.log("  departments:", counts[1]);
console.log("  assets:", counts[2]);
console.log("  budgets:", counts[3]);
console.log("  projects:", counts[4]);
console.log("  categories:", counts[5]);
console.log("  auditLogs:", counts[6]);
console.log("  notifications:", counts[7]);
console.log("  maintenance:", counts[8]);
console.log("  resourceRequests:", counts[9]);

await prisma.$disconnect();
process.exit(0);

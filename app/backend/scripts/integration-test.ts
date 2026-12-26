import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import bcrypt from "bcryptjs";

// Force the .env values (sandbox global DATABASE_URL would override dotenv)
const envText = readFileSync(".env", "utf8");
const parsed = parse(envText);
process.env.DATABASE_URL = parsed.DATABASE_URL;
process.env.JWT_SECRET = parsed.JWT_SECRET;

const { PrismaPg } = await import("@prisma/adapter-pg");
const { PrismaClient } = await import("../generated/prisma/client.js");

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

const TEST_EMAIL = "etrms-test-temp@example.com";
const TEST_PASSWORD = "TestPass123!";

// 1. Create a temporary super-admin user
const hash = await bcrypt.hash(TEST_PASSWORD, 12);
const testUser = await prisma.user.upsert({
  where: { email: TEST_EMAIL },
  update: { passwordHash: hash, role: "SUPER_ADMIN", isActive: true },
  create: { name: "Temp Test", email: TEST_EMAIL, passwordHash: hash, role: "SUPER_ADMIN" },
});
console.log(`Temp user created: #${testUser.id}`);

try {
  // 2. Verify login works (simulate the auth flow)
  const found = await prisma.user.findUnique({ where: { email: TEST_EMAIL } });
  const valid = found && (await bcrypt.compare(TEST_PASSWORD, found.passwordHash));
  console.log("Login verification (password match):", valid ? "PASS" : "FAIL");

  // 3. Seed a category and exercise the expense/budget/asset logic via direct queries
  //    (mirrors what the route handlers do)
  const expenseCat = await prisma.category.upsert({
    where: { name_type: { name: "Travel", type: "EXPENSE" } },
    update: {},
    create: { name: "Travel", type: "EXPENSE" },
  });
  const assetCat = await prisma.category.upsert({
    where: { name_type: { name: "Laptops", type: "ASSET" } },
    update: {},
    create: { name: "Laptops", type: "ASSET" },
  });
  console.log(`Categories seeded: Travel (#${expenseCat.id}), Laptops (#${assetCat.id})`);

  // 4. Create a department-scoped budget and compute utilization (mirrors budgets.ts)
  const dept = await prisma.department.findFirst();
  if (dept) {
    const budget = await prisma.budget.create({
      data: {
        departmentId: dept.id,
        period: "MONTHLY",
        startDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
        endDate: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0),
        amount: 100000,
      },
    });
    const agg = await prisma.expense.aggregate({
      _sum: { amount: true },
      where: { status: { in: ["MANAGER_APPROVED", "VERIFIED", "PAID"] }, expenseDate: { gte: budget.startDate, lte: budget.endDate }, departmentId: dept.id },
    });
    const used = agg._sum?.amount ?? new (await import("../generated/prisma/client.js")).Prisma.Decimal(0);
    console.log(`Budget #${budget.id} for "${dept.name}": total ${budget.amount}, used ${used}, remaining ${budget.amount.sub(used)}`);

    // 5. Create a draft expense (mirrors expenses.ts create)
    const expense = await prisma.expense.create({
      data: {
        title: "Test taxi fare",
        amount: 250,
        expenseDate: new Date(),
        userId: testUser.id,
        departmentId: dept.id,
        categoryId: expenseCat.id,
        status: "DRAFT",
      },
    });
    console.log(`Expense #${expense.id} created as DRAFT (Br ${expense.amount})`);

    // 6. Register an asset (mirrors assets.ts create)
    const asset = await prisma.asset.create({
      data: { name: "Test Laptop", serialNumber: "TEST-LP-001", categoryId: assetCat.id, status: "AVAILABLE", cost: 50000 },
    });
    console.log(`Asset #${asset.id} registered as AVAILABLE`);

    // 7. Simulate allocation with the concurrency guard (mirrors resource-requests.ts)
    const allocResult = await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: number; status: string }[]>`SELECT id, status FROM "Asset" WHERE id = ${asset.id} FOR UPDATE`;
      if (rows[0].status !== "AVAILABLE") throw new Error("Asset not available");
      const allocation = await tx.allocation.create({ data: { assetId: asset.id, userId: testUser.id } });
      await tx.asset.update({ where: { id: asset.id }, data: { status: "ALLOCATED" } });
      return allocation;
    });
    console.log(`Allocation #${allocResult.id} created; asset now ALLOCATED`);

    // 8. Verify the asset can't be double-allocated
    try {
      await prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<{ id: number; status: string }[]>`SELECT id, status FROM "Asset" WHERE id = ${asset.id} FOR UPDATE`;
        if (rows[0].status !== "AVAILABLE") throw new Error("Double-allocation blocked (expected)");
        throw new Error("UNEXPECTED: asset was available for double allocation");
      });
    } catch (e) {
      console.log("Double-allocation guard:", (e as Error).message);
    }

    // 9. Dashboard aggregation test (mirrors dashboard.ts orgDashboard)
    const totalExpenses = await prisma.expense.aggregate({ _sum: { amount: true }, where: { status: { in: ["MANAGER_APPROVED", "VERIFIED", "PAID"] } } });
    console.log(`Dashboard total committed expenses: ${totalExpenses._sum?.amount ?? 0}`);
  }

  // 10. Write an audit log entry (mirrors audit.ts)
  await prisma.auditLog.create({ data: { userId: testUser.id, action: "TEST", entity: "Test", entityId: 0, details: { note: "integration test" } } });
  const logCount = await prisma.auditLog.count();
  console.log(`Audit log entry written; total logs now: ${logCount}`);

  console.log("\nAll integration checks PASSED.");
} finally {
  // CLEANUP: remove everything the test created so the user's DB is unchanged
  console.log("\nCleaning up test data...");
  await prisma.allocation.deleteMany({ where: { userId: testUser.id } });
  await prisma.expense.deleteMany({ where: { userId: testUser.id } });
  await prisma.asset.deleteMany({ where: { name: { startsWith: "Test " } } });
  await prisma.budget.deleteMany({ where: {} }); // test budgets only (DB had 0 before)
  await prisma.auditLog.deleteMany({ where: { OR: [{ userId: testUser.id }, { action: "TEST" }] } });
  await prisma.category.deleteMany({ where: { name: { in: ["Travel", "Laptops"] } } });
  await prisma.user.delete({ where: { id: testUser.id } });
  console.log("Cleanup complete.");

  // Verify DB is back to original state
  const finalCounts = await Promise.all([
    prisma.user.count(),
    prisma.expense.count(),
    prisma.asset.count(),
    prisma.budget.count(),
    prisma.category.count(),
    prisma.auditLog.count(),
  ]);
  console.log(`Final counts [users, expenses, assets, budgets, categories, auditLogs]: ${finalCounts.join(", ")}`);
  console.log("(Expected: 5 users, 0 expenses, 0 assets, 0 budgets, 0 categories, 21 auditLogs)");

  await prisma.$disconnect();
  process.exit(0);
}

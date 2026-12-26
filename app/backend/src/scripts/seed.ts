/**
 * TradeEthiopia ETRMS — demo data seeder.
 *
 * Populates a fresh database with a realistic organization: departments,
 * users for every role, categories, projects, budgets, expenses in every
 * workflow state (including partial payments), assets, allocations,
 * maintenance records, resource requests and notifications.
 *
 *   npm run seed          # seeds only if no users exist yet
 *   npm run seed:force    # wipes all tables, then seeds
 *
 * Demo password for every seeded account: Password123!
 */
import bcrypt from "bcryptjs";
import { PrismaClient, Prisma } from "../../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import "dotenv/config";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

const FORCE = process.argv.includes("--force");
const PASSWORD = bcrypt.hashSync("Password123!", 10);

/** Days ago helper for deterministic-ish dates. */
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

async function main() {
  const existingUsers = await prisma.user.count();
  if (existingUsers > 0 && !FORCE) {
    console.log(`Database already has ${existingUsers} users. Use "npm run seed:force" to reset and reseed.`);
    return;
  }

  console.log(FORCE ? "Force reset: deleting all data…" : "Seeding…");
  // Delete children first to respect FKs.
  await prisma.$transaction([
    prisma.auditLog.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.approval.deleteMany(),
    prisma.attachment.deleteMany(),
    prisma.maintenance.deleteMany(),
    prisma.allocation.deleteMany(),
    prisma.resourceRequest.deleteMany(),
    prisma.asset.deleteMany(),
    prisma.expense.deleteMany(),
    prisma.budget.deleteMany(),
    prisma.project.deleteMany(),
    prisma.category.deleteMany(),
    prisma.department.deleteMany(),
    prisma.user.deleteMany(),
  ]);

  // --- Departments ---
  const [finance, operations, it, hr, procurement, marketing] = await Promise.all([
    prisma.department.create({ data: { name: "Finance", isActive: true } }),
    prisma.department.create({ data: { name: "Operations", isActive: true } }),
    prisma.department.create({ data: { name: "Information Technology", isActive: true } }),
    prisma.department.create({ data: { name: "Human Resources", isActive: true } }),
    prisma.department.create({ data: { name: "Procurement", isActive: true } }),
    prisma.department.create({ data: { name: "Sales & Marketing", isActive: true } }),
  ]);

  // --- Users (demo password: Password123!) ---
  const mkUser = (name: string, email: string, role: string, departmentId?: number) =>
    prisma.user.create({ data: { name, email, role: role as never, passwordHash: PASSWORD, departmentId: departmentId ?? null } });

  const admin = await mkUser("System Administrator", "admin@tradeethiopia.et", "SUPER_ADMIN");
  const mgmt1 = await mkUser("Abebe Kebede", "abebe.kebede@tradeethiopia.et", "MANAGEMENT");
  const mgmt2 = await mkUser("Marta Alemu", "marta.alemu@tradeethiopia.et", "MANAGEMENT");
  const fin1 = await mkUser("Hanna Girma", "hanna.girma@tradeethiopia.et", "FINANCE_OFFICER", finance.id);
  const fin2 = await mkUser("Dawit Tesfaye", "dawit.tesfaye@tradeethiopia.et", "FINANCE_OFFICER", finance.id);
  const resMgr = await mkUser("Solomon Haile", "solomon.haile@tradeethiopia.et", "RESOURCE_MANAGER");

  const mgrFinance = await mkUser("Liya Bekele", "liya.bekele@tradeethiopia.et", "DEPARTMENT_MANAGER", finance.id);
  const mgrOps = await mkUser("Yonas Mekonnen", "yonas.mekonnen@tradeethiopia.et", "DEPARTMENT_MANAGER", operations.id);
  const mgrIt = await mkUser("Kalkidan Assefa", "kalkidan.assefa@tradeethiopia.et", "DEPARTMENT_MANAGER", it.id);
  const mgrHr = await mkUser("Bethel Tesfaye", "bethel.tesfaye@tradeethiopia.et", "DEPARTMENT_MANAGER", hr.id);
  const mgrProc = await mkUser("Nahom Girma", "nahom.girma@tradeethiopia.et", "DEPARTMENT_MANAGER", procurement.id);
  const mgrMkt = await mkUser("Selam Tadesse", "selam.tadesse@tradeethiopia.et", "DEPARTMENT_MANAGER", marketing.id);
  await Promise.all([
    prisma.department.update({ where: { id: finance.id }, data: { managerId: mgrFinance.id } }),
    prisma.department.update({ where: { id: operations.id }, data: { managerId: mgrOps.id } }),
    prisma.department.update({ where: { id: it.id }, data: { managerId: mgrIt.id } }),
    prisma.department.update({ where: { id: hr.id }, data: { managerId: mgrHr.id } }),
    prisma.department.update({ where: { id: procurement.id }, data: { managerId: mgrProc.id } }),
    prisma.department.update({ where: { id: marketing.id }, data: { managerId: mgrMkt.id } }),
  ]);

  const emp1 = await mkUser("Chala Hundesa", "chala.hundesa@tradeethiopia.et", "EMPLOYEE", operations.id);
  const emp2 = await mkUser("Rediet Fikru", "rediet.fikru@tradeethiopia.et", "EMPLOYEE", it.id);
  const emp3 = await mkUser("Girma Wolde", "girma.wolde@tradeethiopia.et", "EMPLOYEE", finance.id);
  const emp4 = await mkUser("Tsion Belay", "tsion.belay@tradeethiopia.et", "EMPLOYEE", marketing.id);
  const emp5 = await mkUser("Mekdes Abebe", "mekdes.abebe@tradeethiopia.et", "EMPLOYEE", hr.id);
  const emp6 = await mkUser("Fikadu Lemma", "fikadu.lemma@tradeethiopia.et", "EMPLOYEE", procurement.id);

  // --- Categories ---
  const expCats = await Promise.all([
    prisma.category.create({ data: { name: "Travel & Per Diem", type: "EXPENSE" } }),
    prisma.category.create({ data: { name: "Office Supplies", type: "EXPENSE" } }),
    prisma.category.create({ data: { name: "Utilities", type: "EXPENSE" } }),
    prisma.category.create({ data: { name: "Software Licenses", type: "EXPENSE" } }),
    prisma.category.create({ data: { name: "Marketing & Advertising", type: "EXPENSE" } }),
    prisma.category.create({ data: { name: "Training", type: "EXPENSE" } }),
    prisma.category.create({ data: { name: "Maintenance & Repairs", type: "EXPENSE" } }),
    prisma.category.create({ data: { name: "Client Hospitality", type: "EXPENSE" } }),
  ]);
  const assetCats = await Promise.all([
    prisma.category.create({ data: { name: "Laptops & Computers", type: "ASSET" } }),
    prisma.category.create({ data: { name: "Office Furniture", type: "ASSET" } }),
    prisma.category.create({ data: { name: "Vehicles", type: "ASSET" } }),
    prisma.category.create({ data: { name: "Networking Equipment", type: "ASSET" } }),
  ]);

  // --- Projects ---
  const proj1 = await prisma.project.create({ data: { name: "Addis Ababa Trade Hub", status: "ACTIVE", managerId: mgrOps.id } });
  const proj2 = await prisma.project.create({ data: { name: "Digital Payments Portal", status: "ACTIVE", managerId: mgrIt.id } });
  const proj3 = await prisma.project.create({ data: { name: "Regional Expansion — Dire Dawa", status: "PLANNED", managerId: mgrMkt.id } });

  // --- Budgets (current month) ---
  const monthStart = new Date();
  monthStart.setDate(1);
  const monthEnd = new Date(monthStart);
  monthEnd.setMonth(monthEnd.getMonth() + 1);
  monthEnd.setDate(0);
  const yearStart = new Date(monthStart);
  yearStart.setMonth(0);
  const yearEnd = new Date(yearStart);
  yearEnd.setMonth(11);
  yearEnd.setDate(31);

  await Promise.all([
    prisma.budget.create({ data: { departmentId: finance.id, period: "MONTHLY", startDate: monthStart, endDate: monthEnd, amount: 250000 } }),
    prisma.budget.create({ data: { departmentId: operations.id, period: "MONTHLY", startDate: monthStart, endDate: monthEnd, amount: 400000 } }),
    prisma.budget.create({ data: { departmentId: it.id, period: "MONTHLY", startDate: monthStart, endDate: monthEnd, amount: 350000 } }),
    prisma.budget.create({ data: { departmentId: marketing.id, period: "MONTHLY", startDate: monthStart, endDate: monthEnd, amount: 300000 } }),
    prisma.budget.create({ data: { projectId: proj1.id, period: "ANNUAL", startDate: yearStart, endDate: yearEnd, amount: 5_000_000 } }),
    prisma.budget.create({ data: { projectId: proj2.id, period: "ANNUAL", startDate: yearStart, endDate: yearEnd, amount: 3_000_000 } }),
  ]);

  // --- Expenses across every workflow state ---
  type ExpenseSeed = {
    title: string; description: string; amount: number; expenseDate: Date;
    status: string; userId: number; departmentId: number; projectId?: number; categoryId: number;
    paymentMethod?: string; isReimbursement?: boolean; isRecurring?: boolean;
    approvals?: Array<{ approverId: number; step: string; decision: string; comment?: string; daysAgo: number }>;
    payments?: Array<{ amount: number; method: string; reference?: string; paidById: number; daysAgo: number }>;
    auditAction?: string;
  };

  const expenseSeeds: ExpenseSeed[] = [
    // Fully paid — normal flow
    {
      title: "Client site visit — Hawassa branch", description: "Travel and per diem for two operations staff.",
      amount: 18500, expenseDate: daysAgo(21), status: "PAID", userId: emp1.id, departmentId: operations.id, categoryId: expCats[0].id,
      paymentMethod: "BANK_TRANSFER", isReimbursement: true,
      approvals: [
        { approverId: mgrOps.id, step: "DEPARTMENT_MANAGER", decision: "APPROVED", comment: "Approved — within travel policy.", daysAgo: 19 },
        { approverId: fin1.id, step: "FINANCE", decision: "APPROVED", comment: "Receipts verified.", daysAgo: 17 },
      ],
      payments: [{ amount: 18500, method: "BANK_TRANSFER", reference: "TT-88412-CBE", paidById: fin1.id, daysAgo: 15 }],
    },
    // Partially paid — larger claim
    {
      title: "Annual software license renewal — Microsoft 365", description: "50 seats, billed annually.",
      amount: 320000, expenseDate: daysAgo(14), status: "PARTIALLY_PAID", userId: emp2.id, departmentId: it.id, categoryId: expCats[3].id, paymentMethod: "CHEQUE",
      approvals: [
        { approverId: mgrIt.id, step: "DEPARTMENT_MANAGER", decision: "APPROVED", comment: "Approved — existing license obligation.", daysAgo: 13 },
        { approverId: fin2.id, step: "FINANCE", decision: "APPROVED", comment: "Invoice and quote matched.", daysAgo: 11 },
      ],
      payments: [{ amount: 200000, method: "CHEQUE", reference: "CHQ-000451", paidById: fin2.id, daysAgo: 9 }],
    },
    // Awaiting department manager review
    {
      title: "Team offsite catering — Q4 planning", description: "Catering for 30 staff, one day.",
      amount: 42000, expenseDate: daysAgo(3), status: "SUBMITTED", userId: emp5.id, departmentId: hr.id, categoryId: expCats[7].id,
    },
    // Manager approved, waiting for finance verification
    {
      title: "Job advertising — senior accountants", description: "Two postings on national job boards for 30 days.",
      amount: 78000, expenseDate: daysAgo(6), status: "MANAGER_APPROVED", userId: emp5.id, departmentId: hr.id, categoryId: expCats[5].id,
      approvals: [{ approverId: mgrHr.id, step: "DEPARTMENT_MANAGER", decision: "APPROVED", comment: "Recruitment is budgeted this quarter.", daysAgo: 5 }],
    },
    // Above the ETB 500,000 threshold → needs management sign-off
    {
      title: "Trade exhibition booth — Addis Chamber", description: "Prime booth, branding materials and setup for the annual trade fair.",
      amount: 615000, expenseDate: daysAgo(8), status: "MANAGER_APPROVED", userId: emp4.id, departmentId: marketing.id, categoryId: expCats[4].id, projectId: proj1.id,
      approvals: [{ approverId: mgrMkt.id, step: "DEPARTMENT_MANAGER", decision: "APPROVED", comment: "Strategic visibility — recommended.", daysAgo: 7 }],
    },
    // Management approved, waiting for finance
    {
      title: "Server room UPS replacement", description: "Two 10kVA units including installation.",
      amount: 742000, expenseDate: daysAgo(12), status: "MANAGER_APPROVED", userId: emp2.id, departmentId: it.id, categoryId: expCats[2].id,
      approvals: [
        { approverId: mgrIt.id, step: "DEPARTMENT_MANAGER", decision: "APPROVED", comment: "Critical infrastructure.", daysAgo: 11 },
        { approverId: mgmt1.id, step: "MANAGEMENT", decision: "APPROVED", comment: "Signed off — within capital plan.", daysAgo: 10 },
      ],
    },
    // Rejected with comment
    {
      title: "VIP dinner — informal client meeting", description: "Requested without prior approval.",
      amount: 56000, expenseDate: daysAgo(16), status: "REJECTED", userId: emp3.id, departmentId: finance.id, categoryId: expCats[7].id,
      approvals: [{ approverId: mgrFinance.id, step: "DEPARTMENT_MANAGER", decision: "REJECTED", comment: "Missing pre-approval and itemized quote.", daysAgo: 15 }],
    },
    // Draft
    {
      title: "Staff transport — field survey Dire Dawa", description: "Draft — estimating bus hire for survey team.",
      amount: 96500, expenseDate: daysAgo(1), status: "DRAFT", userId: emp1.id, departmentId: operations.id, projectId: proj3.id, categoryId: expCats[0].id,
    },
    // Draft from a department manager (auto-approved on creation)
    {
      title: "Procurement committee workshop materials", description: "Printing and stationery for the annual vendor review workshop.",
      amount: 23500, expenseDate: daysAgo(2), status: "MANAGER_APPROVED", userId: mgrProc.id, departmentId: procurement.id, categoryId: expCats[1].id,
      approvals: [{ approverId: mgrProc.id, step: "DEPARTMENT_MANAGER", decision: "APPROVED", comment: "Automatically completed because the requester is the assigned Department Manager.", daysAgo: 2 }],
    },
    // Paid recurring utility
    {
      title: "Head office electricity — monthly bill", description: "Recurring utility payment.",
      amount: 64300, expenseDate: daysAgo(25), status: "PAID", userId: emp3.id, departmentId: finance.id, categoryId: expCats[2].id, paymentMethod: "MOBILE_MONEY", isRecurring: true,
      approvals: [
        { approverId: mgrFinance.id, step: "DEPARTMENT_MANAGER", decision: "APPROVED", comment: "Approved.", daysAgo: 24 },
        { approverId: fin1.id, step: "FINANCE", decision: "APPROVED", comment: "Meter reading attached.", daysAgo: 23 },
      ],
      payments: [{ amount: 64300, method: "MOBILE_MONEY", reference: "TELEBIRR-77120", paidById: fin1.id, daysAgo: 22 }],
    },
    // Paid project expense
    {
      title: "Trade hub site survey equipment hire", description: "Total station and survey team, three days.",
      amount: 148000, expenseDate: daysAgo(30), status: "PAID", userId: emp1.id, departmentId: operations.id, projectId: proj1.id, categoryId: expCats[6].id, paymentMethod: "BANK_TRANSFER",
      approvals: [
        { approverId: mgrOps.id, step: "DEPARTMENT_MANAGER", decision: "APPROVED", comment: "Approved for project budget.", daysAgo: 29 },
        { approverId: fin2.id, step: "FINANCE", decision: "APPROVED", comment: "Verified against contract.", daysAgo: 27 },
      ],
      payments: [{ amount: 148000, method: "BANK_TRANSFER", reference: "TT-87930-CBE", paidById: fin2.id, daysAgo: 26 }],
    },
    // Submitted, above threshold, from IT
    {
      title: "Network switch upgrade — head office", description: "Replace core switches (48-port, PoE+).",
      amount: 512000, expenseDate: daysAgo(4), status: "SUBMITTED", userId: emp2.id, departmentId: it.id, categoryId: assetCats[3].id,
    },
  ];

  for (const seed of expenseSeeds) {
    const created = await prisma.expense.create({
      data: {
        title: seed.title,
        description: seed.description,
        amount: new Prisma.Decimal(seed.amount),
        expenseDate: seed.expenseDate,
        status: seed.status as never,
        paymentMethod: (seed.paymentMethod as never) ?? null,
        isReimbursement: seed.isReimbursement ?? false,
        isRecurring: seed.isRecurring ?? false,
        userId: seed.userId,
        departmentId: seed.departmentId,
        projectId: seed.projectId ?? null,
        categoryId: seed.categoryId,
      },
    });
    if (seed.approvals?.length) {
      await prisma.approval.createMany({
        data: seed.approvals.map((a) => ({
          expenseId: created.id,
          approverId: a.approverId,
          step: a.step as never,
          decision: a.decision as never,
          comment: a.comment ?? null,
          decidedAt: daysAgo(a.daysAgo),
        })),
      });
    }
    if (seed.payments?.length) {
      await prisma.payment.createMany({
        data: seed.payments.map((p) => ({
          expenseId: created.id,
          amount: new Prisma.Decimal(p.amount),
          method: p.method as never,
          reference: p.reference ?? null,
          paidById: p.paidById,
          paidAt: daysAgo(p.daysAgo),
        })),
      });
    }
    await prisma.auditLog.create({
      data: {
        userId: seed.userId,
        action: "CREATE",
        entity: "Expense",
        entityId: created.id,
        details: { title: seed.title, amount: seed.amount, seeded: true },
        createdAt: daysAgo(31),
      },
    });
  }

  // --- Assets ---
  const assets = await Promise.all([
    prisma.asset.create({ data: { name: "Dell Latitude 5440 — Finance shared laptop", serialNumber: "TE-LL-0001", categoryId: assetCats[0].id, purchaseDate: daysAgo(200), cost: 92000, condition: "GOOD", status: "ALLOCATED" } }),
    prisma.asset.create({ data: { name: "HP ProBook 450 — Marketing laptop", serialNumber: "TE-HP-0002", categoryId: assetCats[0].id, purchaseDate: daysAgo(150), cost: 87000, condition: "NEW", status: "ALLOCATED" } }),
    prisma.asset.create({ data: { name: "Lenovo ThinkPad E14 — spare unit", serialNumber: "TE-LN-0003", categoryId: assetCats[0].id, purchaseDate: daysAgo(90), cost: 79500, condition: "NEW", status: "AVAILABLE" } }),
    prisma.asset.create({ data: { name: "Executive desk set — conference room", categoryId: assetCats[1].id, purchaseDate: daysAgo(400), cost: 65000, condition: "GOOD", status: "AVAILABLE" } }),
    prisma.asset.create({ data: { name: "Staff workstation chairs (set of 10)", categoryId: assetCats[1].id, purchaseDate: daysAgo(380), cost: 120000, condition: "FAIR", status: "AVAILABLE" } }),
    prisma.asset.create({ data: { name: "Toyota Hilux — operations field vehicle", serialNumber: "TE-VH-0001", categoryId: assetCats[2].id, purchaseDate: daysAgo(700), cost: 2_800_000, condition: "GOOD", status: "ALLOCATED" } }),
    prisma.asset.create({ data: { name: "Cisco core switch 48-port", serialNumber: "TE-NW-0001", categoryId: assetCats[3].id, purchaseDate: daysAgo(500), cost: 210000, condition: "FAIR", status: "IN_MAINTENANCE" } }),
    prisma.asset.create({ data: { name: "Projector — training room", serialNumber: "TE-PJ-0001", categoryId: assetCats[1].id, purchaseDate: daysAgo(300), cost: 45000, condition: "POOR", status: "DAMAGED" } }),
  ]);

  const allocations = await Promise.all([
    prisma.allocation.create({ data: { assetId: assets[0].id, userId: emp3.id, departmentId: finance.id, assignedAt: daysAgo(180) } }),
    prisma.allocation.create({ data: { assetId: assets[1].id, userId: emp4.id, departmentId: marketing.id, assignedAt: daysAgo(140) } }),
    prisma.allocation.create({ data: { assetId: assets[5].id, departmentId: operations.id, assignedAt: daysAgo(600) } }),
    prisma.allocation.create({ data: { assetId: assets[2].id, userId: emp2.id, departmentId: it.id, assignedAt: daysAgo(30) } }),
  ]);

  // --- Maintenance ---
  await Promise.all([
    prisma.maintenance.create({ data: { assetId: assets[6].id, description: "Port 12 intermittent failure — vendor diagnostics", status: "IN_PROGRESS", scheduledDate: daysAgo(2), cost: null } }),
    prisma.maintenance.create({ data: { assetId: assets[7].id, description: "Lamp burned out and lens crack — assess repair vs replace", status: "REQUESTED" } }),
    prisma.maintenance.create({ data: { assetId: assets[5].id, description: "60,000 km service and tire rotation", status: "COMPLETED", scheduledDate: daysAgo(40), completedDate: daysAgo(38), cost: 12400 } }),
  ]);

  // --- Resource requests ---
  const fulfilledRequest = await prisma.resourceRequest.create({ data: { userId: emp4.id, categoryId: assetCats[1].id, itemName: "Roll-up banners", quantity: 4, priority: "LOW", reason: "Trade fair booth branding.", status: "FULFILLED" } });
  await Promise.all([
    prisma.resourceRequest.create({ data: { userId: emp2.id, categoryId: assetCats[0].id, itemName: "Developer laptop", quantity: 2, priority: "HIGH", neededBy: daysAgo(-30), specifications: "16 GB RAM, SSD, three-year warranty", reason: "Two new hires on the payments portal team.", status: "PENDING" } }),
    prisma.resourceRequest.create({ data: { userId: emp1.id, categoryId: assetCats[1].id, itemName: "Field survey tablet", quantity: 1, priority: "NORMAL", neededBy: daysAgo(-20), specifications: "10-inch, rugged case", reason: "Dire Dawa expansion site surveys.", status: "APPROVED", comment: "Approved — procure within Q4 budget." } }),
    prisma.resourceRequest.create({ data: { userId: emp6.id, categoryId: assetCats[2].id, itemName: "Delivery van (temp hire)", quantity: 1, priority: "URGENT", neededBy: daysAgo(-7), reason: "Bulk procurement pickup this week.", status: "PENDING" } }),
    prisma.resourceRequest.create({ data: { userId: emp5.id, categoryId: assetCats[1].id, itemName: "Recruitment booth furniture", quantity: 1, priority: "NORMAL", reason: "University career fair.", status: "REJECTED", comment: "Reuse existing conference set instead." } }),
  ]);

  // Link the fulfilled request to an allocation for traceability.
  await prisma.allocation.create({
    data: { assetId: assets[4].id, userId: emp4.id, departmentId: marketing.id, requestId: fulfilledRequest.id, assignedAt: daysAgo(10), returnedAt: daysAgo(2) },
  });

  // --- Notifications ---
  await Promise.all([
    prisma.notification.create({ data: { userId: mgrOps.id, message: `New expense request "Team offsite catering — Q4 planning" awaits your review.` } }),
    prisma.notification.create({ data: { userId: mgmt1.id, message: `Expense "Trade exhibition booth — Addis Chamber" (Br 615000) requires management sign-off.` } }),
    prisma.notification.create({ data: { userId: emp2.id, message: `A payment of Br 200000.00 was recorded for your expense "Annual software license renewal — Microsoft 365". Remaining balance: Br 120000.00.` } }),
    prisma.notification.create({ data: { userId: fin1.id, message: `Expense "Job advertising — senior accountants" is ready for finance verification.` } }),
  ]);

  // --- Audit trail for seeded workflow actions ---
  await prisma.auditLog.createMany({
    data: [
      { userId: admin.id, action: "SEED", entity: "System", details: { message: "Demo data loaded" } },
      { userId: mgrOps.id, action: "APPROVE", entity: "Expense", entityId: 1, details: { step: "DEPARTMENT_MANAGER" } },
      { userId: fin1.id, action: "APPROVE", entity: "Expense", entityId: 1, details: { step: "FINANCE" } },
      { userId: fin1.id, action: "PAY", entity: "Expense", entityId: 1, details: { amount: "18500", method: "BANK_TRANSFER" } },
      { userId: resMgr.id, action: "CREATE", entity: "Asset", entityId: 3, details: { name: "Lenovo ThinkPad E14 — spare unit" } },
    ],
  });

  const counts = {
    users: await prisma.user.count(),
    departments: await prisma.department.count(),
    categories: await prisma.category.count(),
    projects: await prisma.project.count(),
    budgets: await prisma.budget.count(),
    expenses: await prisma.expense.count(),
    approvals: await prisma.approval.count(),
    payments: await prisma.payment.count(),
    assets: await prisma.asset.count(),
    allocations: await prisma.allocation.count(),
    maintenance: await prisma.maintenance.count(),
    resourceRequests: await prisma.resourceRequest.count(),
    notifications: await prisma.notification.count(),
    auditLogs: await prisma.auditLog.count(),
  };
  console.log("Seed complete:", counts);
  console.log("\nDemo accounts (password for all: Password123!)");
  console.log("  admin@tradeethiopia.et          SUPER_ADMIN");
  console.log("  abebe.kebede@tradeethiopia.et   MANAGEMENT");
  console.log("  hanna.girma@tradeethiopia.et    FINANCE_OFFICER");
  console.log("  solomon.haile@tradeethiopia.et  RESOURCE_MANAGER");
  console.log("  liya.bekele@tradeethiopia.et    DEPARTMENT_MANAGER (Finance)");
  console.log("  chala.hundesa@tradeethiopia.et  EMPLOYEE (Operations)");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

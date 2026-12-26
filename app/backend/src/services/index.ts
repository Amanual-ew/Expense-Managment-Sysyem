import { prisma } from "../lib/prisma";
import { config } from "../config";
import { AuthService } from "./auth.service";
import { UserService } from "./user.service";
import { DepartmentService } from "./department.service";
import { CategoryService } from "./category.service";
import { ProjectService } from "./project.service";
import { BudgetService } from "./budget.service";
import { ExpenseService } from "./expense.service";
import { ApprovalService } from "./approval.service";
import { PaymentService } from "./payment.service";
import { AssetService } from "./asset.service";
import { ResourceRequestService } from "./resource-request.service";
import { MaintenanceService } from "./maintenance.service";
import { NotificationService } from "./notification.service";
import { AuditService } from "./audit.service";
import { DashboardService } from "./dashboard.service";
import { ReportService } from "./report.service";

/**
 * Single composition root. Every route imports the services it needs from here,
 * so dependencies are explicit and the wiring is in one place.
 */
export const services = {
  auth: new AuthService(prisma, config),
  user: new UserService(prisma),
  department: new DepartmentService(prisma),
  category: new CategoryService(prisma),
  project: new ProjectService(prisma),
  budget: new BudgetService(prisma),
  expense: new ExpenseService(prisma),
  approval: new ApprovalService(prisma),
  payment: new PaymentService(prisma),
  asset: new AssetService(prisma),
  resourceRequest: new ResourceRequestService(prisma),
  maintenance: new MaintenanceService(prisma),
  notification: new NotificationService(prisma),
  audit: new AuditService(prisma),
  dashboard: new DashboardService(prisma),
  report: new ReportService(prisma),
};

export type Services = typeof services;

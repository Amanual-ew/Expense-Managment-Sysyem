import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import { config } from "./config";
import { errorHandler } from "./core/middleware/error-handler";
import { notFoundHandler } from "./core/middleware/not-found";
import { approvalsRouter } from "./routes/approvals";
import { assetsRouter } from "./routes/assets";
import { auditRouter } from "./routes/audit";
import { authRouter } from "./routes/auth";
import { budgetsRouter } from "./routes/budgets";
import { categoriesRouter } from "./routes/categories";
import { dashboardRouter } from "./routes/dashboard";
import { departmentsRouter } from "./routes/departments";
import { expensesRouter } from "./routes/expenses";
import { maintenanceRouter } from "./routes/maintenance";
import { notificationsRouter } from "./routes/notifications";
import { paymentsRouter } from "./routes/payments";
import { projectsRouter } from "./routes/projects";
import { reportsRouter } from "./routes/reports";
import { resourceRequestsRouter } from "./routes/resource-requests";
import { usersRouter } from "./routes/users";

export const app = express();

app.use(cors({ origin: config.clientUrl, credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRouter);
app.use("/api/users", usersRouter);
app.use("/api/departments", departmentsRouter);
app.use("/api/categories", categoriesRouter);
app.use("/api/projects", projectsRouter);
app.use("/api/budgets", budgetsRouter);
app.use("/api/expenses", expensesRouter);
app.use("/api/approvals", approvalsRouter);
app.use("/api/payments", paymentsRouter);
app.use("/api/assets", assetsRouter);
app.use("/api/resource-requests", resourceRequestsRouter);
app.use("/api/maintenance", maintenanceRouter);
app.use("/api/notifications", notificationsRouter);
app.use("/api/audit-logs", auditRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/reports", reportsRouter);

// Unmatched routes
app.use(notFoundHandler);

// Centralized error handler — every thrown AppError is normalized here.
app.use(errorHandler satisfies ErrorRequestHandler);

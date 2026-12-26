import { Router } from "express";
import multer from "multer";
import { existsSync, mkdirSync } from "node:fs";
import { extname, join } from "node:path";
import { asyncHandler } from "../core/utils/async-handler";
import { created, ok, okWithMessage } from "../core/utils/response";
import { validate } from "../core/middleware/validate";
import { requireAuth, requireRole } from "../middleware/auth";
import { audit } from "../lib/audit";
import { services } from "../services";
import { createExpense, updateExpense, expenseListQuery } from "../schemas/expense";
import { idParam } from "../schemas/common";

export const expensesRouter = Router();
expensesRouter.use(requireAuth);

const UPLOAD_DIR = join(process.cwd(), "uploads");
if (!existsSync(UPLOAD_DIR)) mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const random = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${random}${extname(file.originalname)}`);
  },
});

const ALLOWED = new Set(["image/jpeg", "image/png", "application/pdf"]);
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, ALLOWED.has(file.mimetype)),
});

expensesRouter.get("/", validate({ query: expenseListQuery }), asyncHandler(async (req, res) => {
  const q = req.query as unknown as { status?: string; departmentId?: number; projectId?: number; categoryId?: number; search?: string };
  ok(res, await services.expense.list(req.user!, q));
}));

expensesRouter.get("/:id", validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  ok(res, await services.expense.getById(req.user!, id));
}));

expensesRouter.post("/", requireRole("EMPLOYEE", "DEPARTMENT_MANAGER", "MANAGEMENT", "FINANCE_OFFICER", "RESOURCE_MANAGER"), validate({ body: createExpense }), asyncHandler(async (req, res) => {
  const expense = await services.expense.create(req.user!, req.body);
  await audit(req.user!.id, "CREATE", "Expense", expense.id, { title: req.body.title, amount: req.body.amount });
  created(res, expense);
}));

expensesRouter.patch("/:id", validate({ params: idParam, body: updateExpense }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  ok(res, await services.expense.update(req.user!, id, req.body));
}));

expensesRouter.delete("/:id", validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  await services.expense.cancel(req.user!, id);
  okWithMessage(res, null, "Expense cancelled");
}));

expensesRouter.post("/:id/submit", validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  ok(res, await services.expense.submit(req.user!, id));
}));

expensesRouter.post("/:id/attachments", upload.single("file"), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return okWithMessage(res, null, "Invalid id");
  if (!req.file) return okWithMessage(res, null, "Attach a JPG, PNG or PDF file (max 10 MB)");
  const attachment = await services.expense.createAttachment(req.user!, id, req.file);
  await audit(req.user!.id, "UPLOAD", "Attachment", attachment.id, { expenseId: id });
  created(res, attachment);
}));

expensesRouter.get("/:id/attachments/:attId", asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const attId = Number(req.params.attId);
  if (!Number.isInteger(id) || !Number.isInteger(attId)) return okWithMessage(res, null, "Invalid id");
  await services.expense.getById(req.user!, id);
  const attachment = await services.expense.getAttachment(req.user!, id, attId);
  if (!attachment) return okWithMessage(res, null, "Attachment not found");
  res.download(join(UPLOAD_DIR, attachment.filePath), attachment.fileName);
}));

expensesRouter.delete("/:id/attachments/:attId", asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const attId = Number(req.params.attId);
  if (!Number.isInteger(id) || !Number.isInteger(attId)) return okWithMessage(res, null, "Invalid id");
  await services.expense.deleteAttachment(req.user!, id, attId);
  await audit(req.user!.id, "DELETE", "Attachment", attId);
  okWithMessage(res, null, "Attachment deleted");
}));

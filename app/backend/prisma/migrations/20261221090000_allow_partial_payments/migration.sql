-- A single expense may be disbursed through multiple partial payments.
DROP INDEX IF EXISTS "Payment_expenseId_key";
CREATE INDEX IF NOT EXISTS "Payment_expenseId_paidAt_idx" ON "Payment"("expenseId", "paidAt");

-- AuditLog performance: the table grows without bound and is browsed
-- newest-first with filter combinations. Index each filter column together
-- with the sort key so paginated queries use index scans instead of
-- full-table sorts.

CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt" DESC);

CREATE INDEX "AuditLog_entity_createdAt_idx" ON "AuditLog"("entity", "createdAt" DESC);

CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt" DESC);

CREATE INDEX "AuditLog_userId_createdAt_idx" ON "AuditLog"("userId", "createdAt" DESC);

import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "./prisma";

export async function audit(
  userId: number,
  action: string,
  entity: string,
  entityId: number | null,
  details?: Record<string, unknown>,
) {
  await prisma.auditLog.create({
    data: {
      userId,
      action,
      entity,
      entityId,
      ...(details ? { details: details as Prisma.InputJsonValue } : {}),
    },
  });
}

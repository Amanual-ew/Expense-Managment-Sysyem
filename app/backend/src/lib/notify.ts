import { prisma } from "./prisma";

/**
 * Create an in-app notification for a user. Silent — never throws.
 * Used by every module that needs to alert a user about an event.
 */
export async function notify(userId: number, message: string) {
  try {
    await prisma.notification.create({ data: { userId, message } });
  } catch {
    // notifications are best-effort; never break the calling operation
  }
}

/** Notify every user that holds one of the given roles. */
export async function notifyRoles(roles: string[], message: string) {
  try {
    const users = await prisma.user.findMany({
      where: { isActive: true, role: { in: roles as never } },
      select: { id: true },
    });
    if (users.length === 0) return;
    await prisma.notification.createMany({
      data: users.map((u) => ({ userId: u.id, message })),
    });
  } catch {
    // best-effort
  }
}

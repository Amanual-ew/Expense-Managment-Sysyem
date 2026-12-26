import { type PrismaClient } from "../../generated/prisma/client";

export class NotificationService {
  constructor(private readonly prisma: PrismaClient) {}

  async listForUser(userId: number) {
    const [notifications, unread] = await Promise.all([
      this.prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 100 }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
    ]);
    return { notifications, unread };
  }

  async markRead(userId: number, id: number) {
    const n = await this.prisma.notification.findUnique({ where: { id } });
    if (!n || n.userId !== userId) return null;
    return this.prisma.notification.update({ where: { id }, data: { isRead: true } });
  }

  async markAllRead(userId: number) {
    await this.prisma.notification.updateMany({ where: { userId, isRead: false }, data: { isRead: true } });
  }
}

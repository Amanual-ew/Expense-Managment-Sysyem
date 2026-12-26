import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { type PrismaClient } from "../../generated/prisma/client";
import { UnauthorizedError, ValidationError } from "../core/errors";
import { audit } from "../lib/audit";
import { config } from "../config";
import type { Response } from "express";

const PUBLIC_FIELDS = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  departmentId: true,
  department: { select: { name: true } },
} as const;

export class AuthService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly cfg: Pick<typeof config, "jwtSecret" | "isProduction">,
  ) {}

  async login(email: string, password: string, res: Response) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { ...PUBLIC_FIELDS, passwordHash: true },
    });
    const valid = user && (await bcrypt.compare(password, user.passwordHash));
    if (!user || !valid) throw new UnauthorizedError("Wrong email or password");
    if (!user.isActive) throw new UnauthorizedError("Your account is suspended. Please contact your system administrator.");

    this.setTokenCookie(res, user.id);
    const { passwordHash: _passwordHash, ...publicUser } = user;
    return publicUser;
  }

  logout(res: Response) {
    res.clearCookie("token");
  }

  async me(userId: number) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: PUBLIC_FIELDS });
    if (!user) throw new UnauthorizedError();
    return user;
  }

  async changePassword(userId: number, currentPassword: string, newPassword: string) {
    if (newPassword.length < 8 || newPassword.length > 72) {
      throw new ValidationError("New password must be 8 to 72 characters");
    }
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw new ValidationError("Current password is wrong");
    }
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(newPassword, 12) } });
    await audit(userId, "CHANGE_PASSWORD", "User", userId);
  }

  private setTokenCookie(res: Response, userId: number) {
    const token = jwt.sign({}, this.cfg.jwtSecret, { subject: String(userId), expiresIn: "1d" });
    res.cookie("token", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: this.cfg.isProduction,
      maxAge: 24 * 60 * 60 * 1000,
    });
  }

  static get publicFields() {
    return PUBLIC_FIELDS;
  }
}

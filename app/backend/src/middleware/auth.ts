import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import type { Role } from "../../generated/prisma/client";
import { config } from "../config";
import { prisma } from "../lib/prisma";

declare global {
  namespace Express {
    interface Request {
      user?: { id: number; role: Role; departmentId: number | null };
    }
  }
}

export const requireAuth: RequestHandler = async (req, res, next) => {
  const token = req.cookies?.token;
  if (!token) return void res.status(401).json({ message: "Please log in" });

  let userId: number;
  try {
    const payload = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload;
    userId = Number(payload.sub);
  } catch {
    return void res.status(401).json({ message: "Session expired, log in again" });
  }

  // Read from the database so role changes and deactivation apply immediately
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, departmentId: true, isActive: true },
  });
  if (!user?.isActive) {
    return void res.status(403).json({ message: "Your account is suspended. Please contact your system administrator." });
  }

  req.user = { id: user.id, role: user.role, departmentId: user.departmentId };
  next();
};

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return void res.status(403).json({ message: "You do not have permission" });
    }
    next();
  };

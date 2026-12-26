import { z } from "zod";
import { Role } from "../../generated/prisma/client";
import { email } from "./common";

export const createUser = z.object({
  name: z.string().trim().min(2).max(100),
  email,
  password: z.string().min(8).max(72),
  role: z.enum(Role),
  departmentId: z.number().int().positive().nullable(),
});

export const updateUser = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  role: z.enum(Role).optional(),
  departmentId: z.number().int().positive().nullable().optional(),
  isActive: z.boolean().optional(),
});

export const createDepartment = z.object({
  name: z.string().trim().min(2).max(100),
});

export const updateDepartment = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  isActive: z.boolean().optional(),
  managerId: z.number().int().positive().nullable().optional(),
});

export const changePassword = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(72),
});

export const login = z.object({
  email,
  password: z.string().min(1),
});

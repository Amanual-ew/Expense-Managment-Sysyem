import { z } from "zod";
import { ProjectStatus } from "../../generated/prisma/client";

export const createProject = z.object({
  name: z.string().trim().min(2).max(120),
  managerId: z.number().int().positive().nullable().optional(),
  status: z.enum(ProjectStatus).optional(),
});

export const updateProject = createProject.partial();

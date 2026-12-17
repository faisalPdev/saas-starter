import { roleSchema } from "@saas/shared";
import { z } from "zod";

export const sessionSchema = z
  .object({
    userId: z.uuid(),
    email: z.string(),
    role: roleSchema,
    sessionId: z.string().nullable(),
    expiresAt: z.string().nullable(),
  })
  .openapi("Session");
export type Session = z.infer<typeof sessionSchema>;

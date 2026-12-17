import { z } from "zod";
import { emailSchema, passwordSchema } from "./auth";
import { paginationQuerySchema, roleSchema } from "./common";
import { profileSchema } from "./profile";

/** Admin view of a user: profile joined with auth.users metadata. */
export const adminUserSchema = profileSchema.extend({
  emailConfirmedAt: z.string().nullable(),
  lastSignInAt: z.string().nullable(),
  projectCount: z.number().int(),
});
export type AdminUser = z.infer<typeof adminUserSchema>;

export const createUserSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  fullName: z.string().trim().min(1).max(100).optional(),
  role: roleSchema.default("user"),
});
export type CreateUserInput = z.input<typeof createUserSchema>;

export const updateUserSchema = z
  .object({
    fullName: z.string().trim().min(1).max(100).nullable(),
    role: roleSchema,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: "Provide at least one field" });
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const USER_SORT_FIELDS = ["createdAt", "email", "fullName"] as const;

export const listUsersQuerySchema = paginationQuerySchema.extend({
  role: roleSchema.optional(),
  sort: z.enum(USER_SORT_FIELDS).default("createdAt"),
});
export type ListUsersQuery = z.input<typeof listUsersQuerySchema>;
export type ListUsersParams = z.output<typeof listUsersQuerySchema>;

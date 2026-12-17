import type { Profile } from "@saas/shared";
import type { ProfileRow } from "../../infrastructure/database/schema";

export const toProfile = (row: ProfileRow): Profile => ({
  id: row.id,
  email: row.email,
  fullName: row.fullName,
  avatarUrl: row.avatarUrl,
  role: row.role,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

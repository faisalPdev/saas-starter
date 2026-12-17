import {
  adminUserSchema,
  createUserSchema,
  dataEnvelope,
  listEnvelope,
  listUsersQuerySchema,
  updateUserSchema,
} from "@saas/shared";

export const AdminUser = adminUserSchema.openapi("AdminUser");
export const AdminUserResponse = dataEnvelope(AdminUser);
export const AdminUserListResponse = listEnvelope(AdminUser);
export const CreateUser = createUserSchema.openapi("CreateUser");
export const UpdateUser = updateUserSchema.openapi("UpdateUser");
export const ListUsersQuery = listUsersQuerySchema;

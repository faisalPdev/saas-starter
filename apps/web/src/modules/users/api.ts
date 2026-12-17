import type { CreateUserInput, ListUsersQuery, UpdateUserInput } from "@saas/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, unwrap } from "@/lib/api-client";

const users = api?.api.v1.users;
const usersKey = ["admin", "users"] as const;

export function useUsers(query: ListUsersQuery) {
  return useQuery({
    queryKey: [...usersKey, query],
    queryFn: () => unwrap(users.$get({ query: query as Record<string, string> })),
    placeholderData: keepPreviousData,
  });
}

export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateUserInput) => (await unwrap(users.$post({ json: input }))).data,
    meta: { suppressErrorToast: true },
    onSuccess: (user) => {
      toast.success(`Created ${user.email}`);
      return qc.invalidateQueries({ queryKey: usersKey });
    },
  });
}

export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateUserInput }) =>
      (await unwrap(users[":id"].$patch({ param: { id }, json: input }))).data,
    onSuccess: () => {
      toast.success("User updated");
      return qc.invalidateQueries({ queryKey: usersKey });
    },
  });
}

export function useDeleteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unwrap(users[":id"].$delete({ param: { id } })),
    onSuccess: () => {
      toast.success("User deleted");
      return qc.invalidateQueries({ queryKey: usersKey });
    },
  });
}

import type { UpdateProfileInput } from "@saas/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, unwrap } from "@/lib/api-client";
import { authClient } from "@/lib/auth-client";

const profile = api?.api.v1.profile;
export const profileKey = ["profile"] as const;

export function useProfile() {
  return useQuery({
    queryKey: profileKey,
    queryFn: async () => (await unwrap(profile.$get())).data,
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: UpdateProfileInput) => (await unwrap(profile.$patch({ json: input }))).data,
    onSuccess: (data) => {
      qc.setQueryData(profileKey, data);
      // Keep the name shown in the session (sidebar, greeting) in sync.
      void authClient.updateUser({ data: { full_name: data.fullName } });
      toast.success("Profile saved");
    },
  });
}

export function useUploadAvatar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => (await unwrap(profile.avatar.$post({ form: { file } }))).data,
    onSuccess: (data) => {
      qc.setQueryData(profileKey, data);
      toast.success("Avatar updated");
    },
  });
}

export function useRemoveAvatar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => (await unwrap(profile.avatar.$delete())).data,
    onSuccess: (data) => {
      qc.setQueryData(profileKey, data);
      toast.success("Avatar removed");
    },
  });
}

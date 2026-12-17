import type { CreateProjectInput, ListProjectsQuery, Project, UpdateProjectInput } from "@saas/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, unwrap } from "@/lib/api-client";

const projects = api?.api.v1.projects;

export const projectKeys = {
  all: ["projects"] as const,
  list: (query: ListProjectsQuery) => ["projects", "list", query] as const,
  stats: ["projects", "stats"] as const,
};

export function useProjects(query: ListProjectsQuery) {
  return useQuery({
    queryKey: projectKeys.list(query),
    queryFn: () => unwrap(projects.$get({ query: query as Record<string, string> })),
    placeholderData: keepPreviousData, // keep the table visible while paging
  });
}

export function useProjectStats() {
  return useQuery({
    queryKey: projectKeys.stats,
    queryFn: async () => (await unwrap(projects.stats.$get())).data,
  });
}

export function useCreateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateProjectInput) => (await unwrap(projects.$post({ json: input }))).data,
    onSuccess: (project: Project) => {
      toast.success(`Created “${project.name}”`);
      return qc.invalidateQueries({ queryKey: projectKeys.all });
    },
  });
}

export function useUpdateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateProjectInput }) =>
      (await unwrap(projects[":id"].$patch({ param: { id }, json: input }))).data,
    onSuccess: () => {
      toast.success("Project updated");
      return qc.invalidateQueries({ queryKey: projectKeys.all });
    },
  });
}

export function useDeleteProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unwrap(projects[":id"].$delete({ param: { id } })),
    onSuccess: () => {
      toast.success("Project deleted");
      return qc.invalidateQueries({ queryKey: projectKeys.all });
    },
  });
}

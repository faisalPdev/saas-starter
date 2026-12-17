import { zodResolver } from "@hookform/resolvers/zod";
import { type CreateProjectInput, createProjectSchema, PROJECT_STATUSES, type Project } from "@saas/shared";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { SelectField, TextareaField, TextField } from "@/components/shared/form-fields";
import { Spinner } from "@/components/shared/loading-state";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { ApiRequestError } from "@/lib/api-client";
import { useCreateProject, useUpdateProject } from "../api";
import { STATUS_LABELS } from "./project-status-badge";

const statusOptions = PROJECT_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }));

/** Create (no `project`) or edit (with `project`) dialog. */
export function ProjectFormDialog({
  open,
  onOpenChange,
  project,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project?: Project;
}) {
  const create = useCreateProject();
  const update = useUpdateProject();
  const pending = create.isPending || update.isPending;

  const form = useForm<CreateProjectInput>({ resolver: zodResolver(createProjectSchema) });

  useEffect(() => {
    if (open) {
      form.reset({
        name: project?.name ?? "",
        description: project?.description ?? "",
        status: project?.status ?? "active",
      });
    }
  }, [open, project, form]);

  const onSubmit = form.handleSubmit(async (values) => {
    const input = { ...values, description: values.description || null };
    try {
      if (project) await update.mutateAsync({ id: project.id, input });
      else await create.mutateAsync(input);
      onOpenChange(false);
    } catch (err) {
      // Map server-side validation errors onto the form fields.
      if (err instanceof ApiRequestError) {
        for (const [field, messages] of Object.entries(err.fieldErrors)) {
          form.setError(field as keyof CreateProjectInput, { message: messages[0] });
        }
      }
    }
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{project ? "Edit project" : "New project"}</DialogTitle>
          <DialogDescription>
            {project ? "Update the project details." : "Projects are private to you."}
          </DialogDescription>
        </DialogHeader>
        <form id="project-form" onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <TextField control={form.control} name="name" label="Name" autoFocus maxLength={120} />
            <TextareaField control={form.control} name="description" label="Description" rows={4} maxLength={2000} />
            <SelectField control={form.control} name="status" label="Status" options={statusOptions} />
          </FieldGroup>
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={pending}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" form="project-form" disabled={pending}>
            {pending ? <Spinner /> : null}
            {project ? "Save changes" : "Create project"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

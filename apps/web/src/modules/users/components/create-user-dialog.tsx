import { zodResolver } from "@hookform/resolvers/zod";
import { type CreateUserInput, createUserSchema } from "@saas/shared";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { SelectField, TextField } from "@/components/shared/form-fields";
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
import { FormAlert } from "@/modules/auth/components/form-alert";
import { useCreateUser } from "../api";

const roleOptions = [
  { value: "user", label: "User" },
  { value: "admin", label: "Admin" },
] as const;

export function CreateUserDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const create = useCreateUser();
  const form = useForm<CreateUserInput>({ resolver: zodResolver(createUserSchema) });

  useEffect(() => {
    if (open) {
      form.reset({ email: "", password: "", fullName: "", role: "user" });
      create.reset();
    }
  }, [open, form, create.reset]);

  const onSubmit = form.handleSubmit((values) =>
    create.mutate(
      { ...values, fullName: values.fullName || undefined },
      {
        onSuccess: () => onOpenChange(false),
        onError: (err) => {
          if (err instanceof ApiRequestError) {
            for (const [field, messages] of Object.entries(err.fieldErrors)) {
              form.setError(field as keyof CreateUserInput, { message: messages[0] });
            }
          }
        },
      },
    ),
  );

  return (
    <Dialog open={open} onOpenChange={(o) => !create.isPending && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add user</DialogTitle>
          <DialogDescription>
            The account is created with a confirmed email. Share the password securely.
          </DialogDescription>
        </DialogHeader>
        <form id="create-user-form" onSubmit={onSubmit} noValidate>
          <FieldGroup>
            {create.isError &&
            !(create.error instanceof ApiRequestError && create.error.code === "VALIDATION_ERROR") ? (
              <FormAlert>{create.error.message}</FormAlert>
            ) : null}
            <TextField control={form.control} name="email" label="Email" type="email" autoComplete="off" />
            <TextField control={form.control} name="fullName" label="Full name (optional)" autoComplete="off" />
            <TextField
              control={form.control}
              name="password"
              label="Temporary password"
              type="password"
              autoComplete="new-password"
            />
            <SelectField control={form.control} name="role" label="Role" options={roleOptions} />
          </FieldGroup>
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={create.isPending}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" form="create-user-form" disabled={create.isPending}>
            {create.isPending ? <Spinner /> : null}
            Create user
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

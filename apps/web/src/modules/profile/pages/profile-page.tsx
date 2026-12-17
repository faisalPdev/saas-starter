import { zodResolver } from "@hookform/resolvers/zod";
import { type ResetPasswordInput, resetPasswordSchema } from "@saas/shared";
import { useMutation } from "@tanstack/react-query";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { ErrorState } from "@/components/shared/error-state";
import { TextField } from "@/components/shared/form-fields";
import { FullPageSpinner, Spinner } from "@/components/shared/loading-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/format";
import { updatePassword } from "@/modules/auth/api";
import { useProfile, useUpdateProfile } from "../api";
import { AvatarUpload } from "../components/avatar-upload";

const detailsSchema = z.object({ fullName: z.string().trim().min(1, "Name is required").max(100) });

export function ProfilePage() {
  const profile = useProfile();
  if (profile.isPending) return <FullPageSpinner />;
  if (profile.isError) return <ErrorState error={profile.error} onRetry={() => profile.refetch()} />;
  const p = profile.data;

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Profile" description="Manage your personal information and password." />
      <Card>
        <CardHeader>
          <CardTitle>Personal information</CardTitle>
          <CardDescription>
            Member since {formatDate(p.createdAt)} · <Badge variant="secondary">{p.role}</Badge>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <AvatarUpload profile={p} />
          <DetailsForm fullName={p.fullName ?? ""} email={p.email} />
        </CardContent>
      </Card>
      <PasswordCard />
    </div>
  );
}

function DetailsForm({ fullName, email }: { fullName: string; email: string }) {
  const save = useUpdateProfile();
  const form = useForm<z.infer<typeof detailsSchema>>({
    resolver: zodResolver(detailsSchema),
    defaultValues: { fullName },
  });
  useEffect(() => form.reset({ fullName }), [fullName, form]);

  return (
    <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
      <FieldGroup>
        <TextField control={form.control} name="fullName" label="Full name" autoComplete="name" />
        <Field>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input id="email" value={email} disabled readOnly />
        </Field>
        <div>
          <Button type="submit" disabled={save.isPending || !form.formState.isDirty}>
            {save.isPending ? <Spinner /> : null}
            Save
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}

function PasswordCard() {
  const form = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });
  const change = useMutation({
    mutationFn: (v: ResetPasswordInput) => updatePassword(v.password),
    onSuccess: () => {
      toast.success("Password changed");
      form.reset();
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Password</CardTitle>
        <CardDescription>Choose a strong password you don't use elsewhere.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit((v) => change.mutate(v))} noValidate>
          <FieldGroup>
            <TextField
              control={form.control}
              name="password"
              label="New password"
              type="password"
              autoComplete="new-password"
            />
            <TextField
              control={form.control}
              name="confirmPassword"
              label="Confirm password"
              type="password"
              autoComplete="new-password"
            />
            <div>
              <Button type="submit" disabled={change.isPending}>
                {change.isPending ? <Spinner /> : null}
                Change password
              </Button>
            </div>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}

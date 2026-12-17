import { zodResolver } from "@hookform/resolvers/zod";
import { type ResetPasswordInput, resetPasswordSchema } from "@saas/shared";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { TextField } from "@/components/shared/form-fields";
import { FullPageSpinner, Spinner } from "@/components/shared/loading-state";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { updatePassword } from "../api";
import { AuthCard } from "../components/auth-card";
import { FormAlert } from "../components/form-alert";
import { useAuth } from "../hooks/auth-context";

/** Target of the password-reset email. The link signs the user in with a recovery session. */
export function ResetPasswordPage() {
  const { status } = useAuth();
  const navigate = useNavigate();
  const form = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });
  const update = useMutation({
    mutationFn: (v: ResetPasswordInput) => updatePassword(v.password),
    meta: { suppressErrorToast: true },
    onSuccess: () => {
      toast.success("Password updated");
      navigate("/dashboard", { replace: true });
    },
  });

  if (status === "loading") return <FullPageSpinner />;
  if (status === "unauthenticated") {
    return (
      <AuthCard title="Link expired" footer={<Link to="/login">Back to sign in</Link>}>
        <FormAlert>This reset link is invalid or has expired.</FormAlert>
        <Button asChild variant="outline" className="mt-4 w-full">
          <Link to="/forgot-password">Request a new link</Link>
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Choose a new password">
      <form onSubmit={form.handleSubmit((v) => update.mutate(v))} noValidate>
        <FieldGroup>
          {update.isError ? <FormAlert>{update.error.message}</FormAlert> : null}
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
          <Button type="submit" className="w-full" disabled={update.isPending}>
            {update.isPending ? <Spinner /> : null}
            Update password
          </Button>
        </FieldGroup>
      </form>
    </AuthCard>
  );
}

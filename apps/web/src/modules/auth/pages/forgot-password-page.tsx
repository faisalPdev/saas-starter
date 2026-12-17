import { zodResolver } from "@hookform/resolvers/zod";
import { type ForgotPasswordInput, forgotPasswordSchema } from "@saas/shared";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Link } from "react-router";
import { TextField } from "@/components/shared/form-fields";
import { Spinner } from "@/components/shared/loading-state";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { requestPasswordReset } from "../api";
import { AuthCard } from "../components/auth-card";
import { FormAlert } from "../components/form-alert";

export function ForgotPasswordPage() {
  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });
  const reset = useMutation({ mutationFn: requestPasswordReset, meta: { suppressErrorToast: true } });

  return (
    <AuthCard
      title="Reset your password"
      description="We'll email you a link to choose a new password."
      footer={<Link to="/login">Back to sign in</Link>}
    >
      {reset.isSuccess ? (
        // Same message whether or not the account exists, to avoid revealing registered emails.
        <FormAlert variant="success">If an account exists for that email, a reset link is on its way.</FormAlert>
      ) : (
        <form onSubmit={form.handleSubmit((v) => reset.mutate(v))} noValidate>
          <FieldGroup>
            {reset.isError ? <FormAlert>{reset.error.message}</FormAlert> : null}
            <TextField control={form.control} name="email" label="Email" type="email" autoComplete="email" />
            <Button type="submit" className="w-full" disabled={reset.isPending}>
              {reset.isPending ? <Spinner /> : null}
              Send reset link
            </Button>
          </FieldGroup>
        </form>
      )}
    </AuthCard>
  );
}

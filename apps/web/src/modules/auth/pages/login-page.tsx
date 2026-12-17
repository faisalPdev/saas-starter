import { zodResolver } from "@hookform/resolvers/zod";
import { type SignInInput, signInSchema } from "@saas/shared";
import { AuthError } from "@supabase/auth-js";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Link } from "react-router";
import { TextField } from "@/components/shared/form-fields";
import { Spinner } from "@/components/shared/loading-state";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { resendConfirmation, signIn } from "../api";
import { AuthCard } from "../components/auth-card";
import { FormAlert } from "../components/form-alert";

export function LoginPage() {
  const form = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });
  // Navigation happens in <RedirectIfAuthenticated> once the session exists.
  const login = useMutation({ mutationFn: signIn, meta: { suppressErrorToast: true } });
  const resend = useMutation({ mutationFn: resendConfirmation });

  const notConfirmed = login.error instanceof AuthError && login.error.code === "email_not_confirmed";

  return (
    <AuthCard
      title="Sign in"
      description="Welcome back. Enter your email and password."
      footer={
        <span>
          No account?{" "}
          <Link to="/register" className="font-medium text-foreground underline-offset-4 hover:underline">
            Create one
          </Link>
        </span>
      }
    >
      <form onSubmit={form.handleSubmit((v) => login.mutate(v))} noValidate>
        <FieldGroup>
          {login.isError ? (
            <FormAlert>
              {notConfirmed ? (
                <>
                  Please confirm your email first.{" "}
                  <button
                    type="button"
                    className="font-medium underline"
                    disabled={resend.isPending}
                    onClick={() => resend.mutate(form.getValues("email"))}
                  >
                    {resend.isSuccess ? "Email sent" : "Resend link"}
                  </button>
                </>
              ) : (
                login.error.message
              )}
            </FormAlert>
          ) : null}
          <TextField control={form.control} name="email" label="Email" type="email" autoComplete="email" />
          <TextField
            control={form.control}
            name="password"
            label="Password"
            type="password"
            autoComplete="current-password"
          />
          <div className="-mt-3 text-right text-sm">
            <Link to="/forgot-password" className="text-muted-foreground underline-offset-4 hover:underline">
              Forgot password?
            </Link>
          </div>
          <Button type="submit" className="w-full" disabled={login.isPending}>
            {login.isPending ? <Spinner /> : null}
            Sign in
          </Button>
        </FieldGroup>
      </form>
    </AuthCard>
  );
}

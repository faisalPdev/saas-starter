import { zodResolver } from "@hookform/resolvers/zod";
import { type SignUpInput, signUpSchema } from "@saas/shared";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router";
import { TextField } from "@/components/shared/form-fields";
import { Spinner } from "@/components/shared/loading-state";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { signUp } from "../api";
import { AuthCard } from "../components/auth-card";
import { FormAlert } from "../components/form-alert";

export function RegisterPage() {
  const navigate = useNavigate();
  const form = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { fullName: "", email: "", password: "", confirmPassword: "" },
  });
  const register = useMutation({
    mutationFn: signUp,
    meta: { suppressErrorToast: true },
    onSuccess: ({ needsEmailConfirmation }, values) => {
      // Without email confirmation Supabase signs the user in immediately and
      // <RedirectIfAuthenticated> takes them to the dashboard.
      if (needsEmailConfirmation) navigate(`/verify-email?email=${encodeURIComponent(values.email)}`);
    },
  });

  return (
    <AuthCard
      title="Create an account"
      description="Get started in less than a minute."
      footer={
        <span>
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
            Sign in
          </Link>
        </span>
      }
    >
      <form onSubmit={form.handleSubmit((v) => register.mutate(v))} noValidate>
        <FieldGroup>
          {register.isError ? <FormAlert>{register.error.message}</FormAlert> : null}
          <TextField control={form.control} name="fullName" label="Full name" autoComplete="name" />
          <TextField control={form.control} name="email" label="Email" type="email" autoComplete="email" />
          <TextField
            control={form.control}
            name="password"
            label="Password"
            type="password"
            autoComplete="new-password"
            description="At least 8 characters, with a letter and a number."
          />
          <TextField
            control={form.control}
            name="confirmPassword"
            label="Confirm password"
            type="password"
            autoComplete="new-password"
          />
          <Button type="submit" className="w-full" disabled={register.isPending}>
            {register.isPending ? <Spinner /> : null}
            Create account
          </Button>
        </FieldGroup>
      </form>
    </AuthCard>
  );
}

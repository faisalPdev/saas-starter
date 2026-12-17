import { useMutation } from "@tanstack/react-query";
import { MailCheck } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { resendConfirmation } from "../api";
import { AuthCard } from "../components/auth-card";

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const email = params.get("email") ?? "";
  const resend = useMutation({
    mutationFn: () => resendConfirmation(email),
    onSuccess: () => toast.success("Confirmation email sent"),
  });

  return (
    <AuthCard title="Check your email" footer={<Link to="/login">Back to sign in</Link>}>
      <div className="flex flex-col items-center gap-4 text-center">
        <MailCheck className="size-10 text-muted-foreground" aria-hidden />
        <p className="text-sm text-muted-foreground">
          We sent a confirmation link to {email ? <strong className="text-foreground">{email}</strong> : "your inbox"}.
          Open it to activate your account.
        </p>
        {email ? (
          <Button variant="outline" onClick={() => resend.mutate()} disabled={resend.isPending}>
            Resend email
          </Button>
        ) : null}
      </div>
    </AuthCard>
  );
}

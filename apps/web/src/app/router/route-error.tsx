import { isRouteErrorResponse, Link, useRouteError } from "react-router";
import { Button } from "@/components/ui/button";

export function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <ErrorPage
      title={notFound ? "Page not found" : "Something went wrong"}
      detail={notFound ? undefined : String(error)}
    />
  );
}

export function NotFoundPage() {
  return <ErrorPage title="Page not found" />;
}

function ErrorPage({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 p-4 text-center">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {detail ? <p className="max-w-md text-sm text-muted-foreground">{detail}</p> : null}
      <Button asChild>
        <Link to="/">Go home</Link>
      </Button>
    </div>
  );
}

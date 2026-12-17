import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiRequestError } from "./api-client";
import { authClient } from "./auth-client";

const isClientError = (err: unknown) => err instanceof ApiRequestError && err.status >= 400 && err.status < 500;

function handleAuthFailure(err: unknown) {
  // The API rejected our token (expired beyond refresh, or the user was deleted).
  if (err instanceof ApiRequestError && err.status === 401) void authClient.signOut();
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiRequestError) return err.message;
  if (err instanceof Error) return err.message;
  return "Something went wrong";
}

export function createQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({ onError: handleAuthFailure }),
    mutationCache: new MutationCache({
      onError: (err, _vars, _ctx, mutation) => {
        handleAuthFailure(err);
        // Mutations can opt out (e.g. forms that show errors inline).
        if (mutation.meta?.suppressErrorToast) return;
        toast.error(errorMessage(err));
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // Never retry 4xx: the request is wrong, retrying will not help.
        retry: (count, err) => !isClientError(err) && count < 2,
      },
    },
  });
}

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: { suppressErrorToast?: boolean };
  }
}

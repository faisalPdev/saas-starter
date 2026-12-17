import { AuthClient } from "@supabase/auth-js";
import { env, envResult } from "./env";

/**
 * Supabase Auth client for the browser. Only the auth module of Supabase is
 * bundled (not storage/realtime/postgrest): all data goes through the API.
 * Uses the publishable key; RLS protects data even if the key is misused.
 */
export const authClient = envResult.ok
  ? new AuthClient({
      url: `${env.supabaseUrl}/auth/v1`,
      headers: { apikey: env.supabasePublishableKey },
      storageKey: `sb-${new URL(env.supabaseUrl).hostname.split(".")[0]}-auth-token`,
      flowType: "pkce",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    })
  : (undefined as unknown as InstanceType<typeof AuthClient>);

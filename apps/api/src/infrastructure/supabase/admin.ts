import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "../../core/errors/app-error";

/** Privileged Supabase Auth operations. Server-side only: uses the secret key. */
export interface AuthAdmin {
  createUser(input: { email: string; password: string; fullName?: string }): Promise<{ id: string }>;
  deleteUser(id: string): Promise<void>;
}

export function createServiceClient(supabaseUrl: string, secretKey: string): SupabaseClient {
  return createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export function createSupabaseAuthAdmin(client: SupabaseClient): AuthAdmin {
  return {
    async createUser({ email, password, fullName }) {
      const { data, error } = await client.auth.admin.createUser({
        email,
        password,
        // Admin-created accounts are trusted; skip the verification email.
        email_confirm: true,
        user_metadata: fullName ? { full_name: fullName } : {},
      });
      if (error) {
        if (error.status === 422 || /already/i.test(error.message)) {
          throw AppError.conflict("A user with this email already exists");
        }
        throw new Error(`Supabase createUser failed: ${error.message}`);
      }
      return { id: data.user.id };
    },
    async deleteUser(id) {
      const { error } = await client.auth.admin.deleteUser(id);
      if (error) {
        if (error.status === 404) throw AppError.notFound("User");
        throw new Error(`Supabase deleteUser failed: ${error.message}`);
      }
    },
  };
}

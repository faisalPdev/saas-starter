import type { SupabaseClient } from "@supabase/supabase-js";
import { keyFromPublicUrl, type StorageAdapter } from "./storage";

/** Supabase Storage via the service client. The bucket is created by a migration. */
export function createSupabaseStorage(client: SupabaseClient, supabaseUrl: string, bucket = "avatars"): StorageAdapter {
  const publicBase = `${supabaseUrl}/storage/v1/object/public/${bucket}`;
  return {
    provider: "supabase",
    async put(key, body, contentType) {
      const { error } = await client.storage.from(bucket).upload(key, body, {
        contentType,
        cacheControl: "31536000",
        upsert: false,
      });
      if (error) throw new Error(`Supabase Storage upload failed: ${error.message}`);
      return `${publicBase}/${key}`;
    },
    async delete(key) {
      const { error } = await client.storage.from(bucket).remove([key]);
      if (error) throw new Error(`Supabase Storage delete failed: ${error.message}`);
    },
    keyFromUrl: (url) => keyFromPublicUrl(url, publicBase),
  };
}

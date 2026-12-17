import type { R2Bucket } from "@cloudflare/workers-types";
import { keyFromPublicUrl, type StorageAdapter } from "./storage";

/** Cloudflare R2. Requires a public bucket domain (R2_PUBLIC_URL) to serve files. */
export function createR2Storage(bucket: R2Bucket, publicUrl: string): StorageAdapter {
  return {
    provider: "r2",
    async put(key, body, contentType) {
      await bucket.put(key, body, {
        httpMetadata: { contentType, cacheControl: "public, max-age=31536000, immutable" },
      });
      return `${publicUrl}/${key}`;
    },
    async delete(key) {
      await bucket.delete(key);
    },
    keyFromUrl: (url) => keyFromPublicUrl(url, publicUrl),
  };
}

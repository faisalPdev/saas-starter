/**
 * Object storage port. Implementations: Cloudflare R2 (when the STORAGE_BUCKET
 * binding is configured) or Supabase Storage (default).
 */
export interface StorageAdapter {
  readonly provider: "r2" | "supabase";
  /** Stores an object and returns its public URL. */
  put(key: string, body: ArrayBuffer, contentType: string): Promise<string>;
  delete(key: string): Promise<void>;
  /** Maps a public URL produced by `put` back to its key (or undefined if foreign). */
  keyFromUrl(url: string): string | undefined;
}

export function keyFromPublicUrl(url: string, publicBase: string): string | undefined {
  const prefix = `${publicBase}/`;
  if (!url.startsWith(prefix)) return undefined;
  const key = url.slice(prefix.length).split("?")[0];
  return key ? decodeURIComponent(key) : undefined;
}

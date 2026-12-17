import { AVATAR_MAX_BYTES, type AVATAR_MIME_TYPES, type Profile, type UpdateProfileInput } from "@saas/shared";
import { eq } from "drizzle-orm";
import { AppError } from "../../core/errors/app-error";
import type { Logger } from "../../core/logging/logger";
import type { AuthContext } from "../../core/types/env";
import { type Database, withRls } from "../../infrastructure/database/client";
import { profiles } from "../../infrastructure/database/schema";
import type { StorageAdapter } from "../../infrastructure/storage/storage";
import { toProfile } from "./profile.mapper";

interface Ctx {
  db: Database;
  auth: AuthContext;
}

// All profile reads/writes run under RLS as the calling user.
export async function getProfile({ db, auth }: Ctx): Promise<Profile> {
  const row = await withRls(db, auth.claims, (tx) =>
    tx.query.profiles.findFirst({ where: eq(profiles.id, auth.userId) }),
  );
  if (!row) throw AppError.notFound("Profile");
  return toProfile(row);
}

export async function updateProfile({ db, auth }: Ctx, input: UpdateProfileInput): Promise<Profile> {
  const [row] = await withRls(db, auth.claims, (tx) =>
    tx.update(profiles).set({ fullName: input.fullName }).where(eq(profiles.id, auth.userId)).returning(),
  );
  if (!row) throw AppError.notFound("Profile");
  return toProfile(row);
}

const EXTENSIONS: Record<(typeof AVATAR_MIME_TYPES)[number], string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/** Magic-byte sniffing: the declared Content-Type is client-controlled. */
function sniffImageType(bytes: Uint8Array): (typeof AVATAR_MIME_TYPES)[number] | undefined {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP")
    return "image/webp";
  return undefined;
}

export async function setAvatar(
  { db, auth, storage, logger }: Ctx & { storage: StorageAdapter; logger: Logger },
  file: File,
): Promise<Profile> {
  if (file.size > AVATAR_MAX_BYTES) throw new AppError("PAYLOAD_TOO_LARGE", "Avatar must be 2 MB or smaller");
  const body = await file.arrayBuffer();
  const type = sniffImageType(new Uint8Array(body.slice(0, 12)));
  if (!type) throw AppError.badRequest("Avatar must be a PNG, JPEG or WebP image");

  const key = `${auth.userId}/${crypto.randomUUID()}.${EXTENSIONS[type]}`;
  const url = await storage.put(key, body, type);

  const { previous, row } = await withRls(db, auth.claims, async (tx) => {
    const current = await tx.query.profiles.findFirst({
      columns: { avatarUrl: true },
      where: eq(profiles.id, auth.userId),
    });
    const [updated] = await tx.update(profiles).set({ avatarUrl: url }).where(eq(profiles.id, auth.userId)).returning();
    return { previous: current?.avatarUrl, row: updated };
  });
  if (!row) throw AppError.notFound("Profile");

  await removeObject(storage, logger, previous);
  return toProfile(row);
}

export async function removeAvatar({
  db,
  auth,
  storage,
  logger,
}: Ctx & { storage: StorageAdapter; logger: Logger }): Promise<Profile> {
  const { previous, row } = await withRls(db, auth.claims, async (tx) => {
    const current = await tx.query.profiles.findFirst({
      columns: { avatarUrl: true },
      where: eq(profiles.id, auth.userId),
    });
    const [updated] = await tx
      .update(profiles)
      .set({ avatarUrl: null })
      .where(eq(profiles.id, auth.userId))
      .returning();
    return { previous: current?.avatarUrl, row: updated };
  });
  if (!row) throw AppError.notFound("Profile");
  await removeObject(storage, logger, previous);
  return toProfile(row);
}

async function removeObject(storage: StorageAdapter, logger: Logger, url: string | null | undefined) {
  const key = url ? storage.keyFromUrl(url) : undefined;
  if (!key) return;
  // Best effort: an orphaned object is preferable to failing the user's request.
  await storage
    .delete(key)
    .catch((err) => logger.warn("Failed to delete old avatar", { key, errorMessage: String(err) }));
}

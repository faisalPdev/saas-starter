import { AVATAR_MAX_BYTES, AVATAR_MIME_TYPES, type Profile } from "@saas/shared";
import { Upload } from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";
import { Spinner } from "@/components/shared/loading-state";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { initials } from "@/lib/format";
import { useRemoveAvatar, useUploadAvatar } from "../api";

export function AvatarUpload({ profile }: { profile: Profile }) {
  const input = useRef<HTMLInputElement>(null);
  const upload = useUploadAvatar();
  const remove = useRemoveAvatar();
  const busy = upload.isPending || remove.isPending;

  const onFile = (file: File | undefined) => {
    if (!file) return;
    // Client-side checks for fast feedback; the API re-validates the actual bytes.
    if (!(AVATAR_MIME_TYPES as readonly string[]).includes(file.type)) {
      toast.error("Choose a PNG, JPEG or WebP image");
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      toast.error("Images must be 2 MB or smaller");
      return;
    }
    upload.mutate(file);
  };

  return (
    <div className="flex items-center gap-4">
      <Avatar className="size-16">
        {profile.avatarUrl ? <AvatarImage src={profile.avatarUrl} alt="Your avatar" /> : null}
        <AvatarFallback className="text-lg">{initials(profile.fullName, profile.email)}</AvatarFallback>
      </Avatar>
      <div className="flex flex-wrap gap-2">
        <input
          ref={input}
          type="file"
          accept={AVATAR_MIME_TYPES.join(",")}
          className="sr-only"
          aria-label="Upload avatar"
          onChange={(e) => {
            onFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Button variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
          {upload.isPending ? <Spinner /> : <Upload />}
          Upload
        </Button>
        {profile.avatarUrl ? (
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => remove.mutate()}>
            Remove
          </Button>
        ) : null}
      </div>
    </div>
  );
}

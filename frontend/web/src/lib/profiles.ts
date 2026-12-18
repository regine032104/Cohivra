import type { Member, Snapshot, Workspace } from "@cohivra/shared";
import { updateLocalProfile } from "./local";
import { supabase } from "./supabase";

export function pictureOf(record?: Workspace | Member): string | undefined {
  const photo = (record as {web_avatar?: unknown} | undefined)?.web_avatar;
  return typeof photo === "string" && photo.startsWith("data:image/jpeg;base64,/9j/") ? photo : undefined;
}

export function canManagePhoto(me: Member | undefined, member?: Member) {
  return !!me && (me.user_id === member?.user_id || me.role === "owner" ||
    (me.role === "admin" && (!member || member.role === "member" || member.role === "viewer")));
}

// Keep only a square thumbnail. Re-encoding strips the original file's metadata.
export async function thumbnail(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Choose a JPG, PNG or WebP image.");
  if (file.size > 10 * 1024 * 1024) throw new Error("Choose a picture smaller than 10 MB.");
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("This image couldn’t be opened. Try a different picture.");
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser couldn’t prepare the photo.");
    const side = Math.min(bitmap.width, bitmap.height);
    for (const size of [192, 144, 96]) {
      canvas.width = canvas.height = size;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(bitmap, (bitmap.width-side)/2, (bitmap.height-side)/2, side, side, 0, 0, size, size);
      const photo = canvas.toDataURL("image/jpeg", 0.84);
      if (photo.length <= 24576 && photo.startsWith("data:image/jpeg;base64,/9j/")) return photo;
    }
    throw new Error("This photo couldn’t be resized. Try another picture.");
  } finally {
    bitmap.close();
  }
}

interface ProfileChange {
  userId: string | null;
  details?: { name: string; position: string };
  photo?: string | null;
}

export async function saveProfile(data: Snapshot, { userId, details, photo }: ProfileChange) {
  const me = data.members.find(m => m.user_id === data.userId);
  const target = data.members.find(m => m.user_id === userId);
  if ((userId !== null && !target) || !canManagePhoto(me, target) || (details && userId !== data.userId))
    throw new Error("You don’t have permission to change this profile.");
  if (supabase) {
    const { error } = await supabase.rpc("save_web_profile", {
      target_workspace: data.workspace.id, target_user: userId,
      new_name: details?.name ?? null, new_position: details?.position ?? null,
      change_photo: photo !== undefined, new_photo: photo ?? null,
    });
    if (error) throw new Error(error.code === "PGRST202"
      ? "Profile saving needs the workspace database update. Your changes haven’t been saved."
      : error.message);
    return;
  }
  await updateLocalProfile(snapshot => {
    const record = userId === null ? snapshot.workspace : snapshot.members.find(m => m.user_id === userId);
    if (!record || snapshot.workspace.id !== data.workspace.id) throw new Error("This profile is no longer available.");
    if (details) Object.assign(record, {full_name: details.name, position: details.position || null});
    if (photo !== undefined) Object.assign(record, {web_avatar: photo});
  });
}

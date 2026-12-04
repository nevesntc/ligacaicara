import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { userPhotos, users } from "@/lib/db/schema";
import { MAX_PHOTO_BYTES, detectImageMime } from "@/lib/domain/image";
import { DomainError } from "./errors";

/** Salva a foto de perfil (já reduzida no navegador). Confere tamanho e formato pelos bytes. */
export async function savePhoto(userId: string, file: File): Promise<void> {
  if (file.size === 0) throw new DomainError("Escolha uma imagem.");
  if (file.size > MAX_PHOTO_BYTES) throw new DomainError("Imagem muito grande. Tente outra foto.");
  const data = Buffer.from(await file.arrayBuffer());
  const mimeType = detectImageMime(data);
  if (!mimeType) throw new DomainError("Formato não suportado. Use JPG, PNG ou WEBP.");

  const now = new Date();
  await db().transaction(async (tx) => {
    await tx
      .insert(userPhotos)
      .values({ userId, mimeType, data, updatedAt: now })
      .onConflictDoUpdate({ target: userPhotos.userId, set: { mimeType, data, updatedAt: now } });
    await tx.update(users).set({ photoUpdatedAt: now }).where(eq(users.id, userId));
  });
}

export async function removePhoto(userId: string): Promise<void> {
  await db().transaction(async (tx) => {
    await tx.delete(userPhotos).where(eq(userPhotos.userId, userId));
    await tx.update(users).set({ photoUpdatedAt: null }).where(eq(users.id, userId));
  });
}

export async function getPhoto(userId: string) {
  const [row] = await db().select().from(userPhotos).where(eq(userPhotos.userId, userId)).limit(1);
  return row ?? null;
}

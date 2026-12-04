import { getPhoto } from "@/lib/services/photos";
import { uuidSchema } from "@/lib/validation";

/** Serve a foto de perfil. A URL leva ?v=<data da foto>, então pode ser cacheada por muito tempo. */
export async function GET(_request: Request, { params }: RouteContext<"/api/fotos/[userId]">): Promise<Response> {
  const { userId } = await params;
  if (!uuidSchema.safeParse(userId).success) return new Response(null, { status: 404 });
  const photo = await getPhoto(userId);
  if (!photo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(photo.data), {
    headers: {
      "Content-Type": photo.mimeType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}

import { getSessionUser } from "@/lib/auth/session";
import { searchAthletes } from "@/lib/services/registrations";

/** Busca de atletas cadastrados (só para quem está logado). Retorna apenas nome e foto. */
export async function GET(request: Request): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "não autenticado" }, { status: 401 });
  const query = new URL(request.url).searchParams.get("busca") ?? "";
  if (query.length > 60) return Response.json([]);
  const results = await searchAthletes(query, user.id);
  return Response.json(results, { headers: { "Cache-Control": "private, no-store" } });
}

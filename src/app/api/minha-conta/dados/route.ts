import { getSessionUser } from "@/lib/auth/session";
import { exportUserData } from "@/lib/services/accounts";

/** LGPD — direito de acesso/portabilidade: baixa os dados do titular em JSON. */
export async function GET(): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "não autenticado" }, { status: 401 });
  const data = await exportUserData(user.id);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="meus-dados-liga-caicara.json"',
      "Cache-Control": "no-store",
    },
  });
}

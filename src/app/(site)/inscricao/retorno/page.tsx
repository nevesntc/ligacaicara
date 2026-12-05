import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/guards";
import { listUserRegistrations, syncPaymentFromMercadoPago } from "@/lib/services/registrations";
import { firstParam } from "@/lib/url";

export const metadata: Metadata = { title: "Pagamento" };

/**
 * Página de retorno do Mercado Pago. Não confia nos parâmetros da URL:
 * consulta o pagamento na API e só então mostra o resultado.
 * (O webhook faz o mesmo em segundo plano; aqui é só para o atleta ver na hora.)
 */
export default async function PaymentReturnPage({ searchParams }: PageProps<"/inscricao/retorno">) {
  const user = await requireUser("/minha-conta");
  const sp = await searchParams;
  const paymentId = firstParam(sp.payment_id) ?? firstParam(sp.collection_id);

  let status: "paid" | "pending" | "cancelled" | "refunded" | "unknown" = "unknown";
  if (paymentId && /^\d+$/.test(paymentId)) {
    try {
      const result = await syncPaymentFromMercadoPago(paymentId, "retorno");
      const mine = result && (await listUserRegistrations(user.id)).some((r) => r.id === result.registrationId);
      if (result && mine) status = result.status;
    } catch (error) {
      console.error("[retorno-pagamento]", error);
    }
  }

  const content = {
    paid: { icon: "✅", title: "Pagamento confirmado!", text: "Sua inscrição está garantida. A organização vai montar as duplas e divulgar os grupos." },
    pending: { icon: "⏳", title: "Pagamento em análise", text: "Assim que o Mercado Pago confirmar, sua inscrição muda para “Pago” automaticamente." },
    cancelled: { icon: "✖️", title: "Inscrição cancelada", text: "Esta inscrição foi cancelada. Fale com a organização se tiver dúvidas." },
    refunded: { icon: "↩️", title: "Pagamento devolvido", text: "Este pagamento foi reembolsado ou estornado. Fale com a organização se tiver dúvidas." },
    unknown: { icon: "ℹ️", title: "Estamos verificando seu pagamento", text: "Confira o status em Minha conta em alguns instantes." },
  }[status];

  return (
    <div className="mx-auto max-w-md space-y-5 py-6 text-center">
      <div className="text-6xl">{content.icon}</div>
      <h1 className="display text-4xl text-white">{content.title}</h1>
      <p className="text-sky/80">{content.text}</p>
      <Link href="/minha-conta" className="btn btn-primary">
        Ir para Minha conta
      </Link>
    </div>
  );
}

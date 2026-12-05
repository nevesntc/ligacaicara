import type { Metadata } from "next";
import { ActionForm } from "@/components/ui/action-form";
import { PillTabs } from "@/components/ui/pill-tabs";
import { RegistrationStatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatDateTime, formatMoney } from "@/lib/format";
import { listActiveCategoriesWithEvent } from "@/lib/services/catalog";
import { listRegistrationsForAdmin } from "@/lib/services/registrations";
import { firstParam, withParams } from "@/lib/url";
import { deleteRegistrationAction, resyncPaymentAction, setRegistrationConfirmedAction, setRegistrationStatusAction } from "../actions";

export const metadata: Metadata = { title: "Inscrições" };

const STATUSES = [
  { key: undefined, label: "Todas" },
  { key: "awaiting", label: "Pagas · em confirmação" },
  { key: "paid", label: "Pagas (todas)" },
  { key: "pending", label: "Aguardando pagamento" },
  { key: "cancelled", label: "Canceladas" },
] as const;

export default async function AdminRegistrationsPage({ searchParams }: PageProps<"/admin/inscricoes">) {
  const sp = await searchParams;
  const categories = await listActiveCategoriesWithEvent();
  const multipleEvents = new Set(categories.map((c) => c.tournamentId)).size > 1;
  const categoria = firstParam(sp.categoria);
  const statusParam = firstParam(sp.status);
  const status = STATUSES.find((s) => s.key === statusParam)?.key;
  const categoryId = categories.find((c) => c.id === categoria)?.id;
  const regs = await listRegistrationsForAdmin({ categoryId, status, activeEventsOnly: true });
  const filters = { categoria: categoryId, status };

  return (
    <div className="space-y-5">
      <h1 className="display text-4xl text-white">Inscrições</h1>
      <div className="space-y-2">
        <PillTabs
          size="sm"
          label="Filtrar por situação"
          items={STATUSES.map((s) => ({ href: withParams("/admin/inscricoes", filters, { status: s.key }), label: s.label, active: status === s.key }))}
        />
        <PillTabs
          size="sm"
          label="Filtrar por categoria"
          items={[
            { href: withParams("/admin/inscricoes", filters, { categoria: undefined }), label: "Todas as categorias", active: !categoryId },
            ...categories.map((c) => ({ href: withParams("/admin/inscricoes", filters, { categoria: c.id }), label: multipleEvents ? `${c.tournamentName} · ${c.name}` : c.name, active: c.id === categoryId })),
          ]}
        />
      </div>
      <p className="text-sm text-sky/70">{regs.length} inscrição(ões)</p>

      <ul className="space-y-2">
        {regs.map((r) => (
          <li key={r.id} className="card flex flex-col gap-3 p-4 md:flex-row md:items-center">
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="flex flex-wrap items-center gap-2 font-bold text-white">
                {r.userName} <RegistrationStatusBadge status={r.status} confirmed={r.confirmedAt !== null} />
                {r.paidManually && <span className="text-[11px] text-sky/60">(baixa manual)</span>}
              </p>
              <p className="truncate text-sm text-sky/70">
                {r.userEmail} {r.userPhone && `· ${r.userPhone}`}
              </p>
              <p className="text-sm text-sky/70">
                {multipleEvents && `${r.tournamentName} · `}
                {r.categoryName} · {formatMoney(r.amountCents)}
              </p>
              {(r.partnerName || r.partnerRegisteredName) && (
                <p className="text-sm text-sky/80">
                  Quer jogar com <b className="text-white">{r.partnerRegisteredName ?? r.partnerName}</b>{" "}
                  {r.partnerUserId ? (
                    <span className="text-xs text-emerald-300">(cadastrado ✓)</span>
                  ) : (
                    <span className="text-xs text-amber-300">(só o nome, sem cadastro)</span>
                  )}
                </p>
              )}
              <p className="text-xs text-sky/50">
                Inscrito em {formatDateTime(r.createdAt)}
                {r.paidAt && ` · pago em ${formatDateTime(r.paidAt)}`}
                {r.mpPaymentId && ` · MP #${r.mpPaymentId} (${r.mpStatus})`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {r.status === "paid" && (
                <ActionForm action={setRegistrationConfirmedAction}>
                  <input type="hidden" name="registrationId" value={r.id} />
                  <input type="hidden" name="confirmed" value={r.confirmedAt ? "false" : "true"} />
                  <SubmitButton className={`btn text-xs ${r.confirmedAt ? "btn-ghost" : "btn-primary"}`}>
                    {r.confirmedAt ? "Desfazer confirmação" : "Confirmar inscrição"}
                  </SubmitButton>
                </ActionForm>
              )}
              {r.mpPaymentId && (
                <ActionForm action={resyncPaymentAction}>
                  <input type="hidden" name="paymentId" value={r.mpPaymentId} />
                  <SubmitButton className="btn btn-ghost text-xs" pendingText="Consultando...">
                    Consultar Mercado Pago
                  </SubmitButton>
                </ActionForm>
              )}
              {/* Um formulário só para as mudanças de situação: ele continua na tela depois
                  da mudança, então a mensagem (ex.: "retirado da dupla") fica visível. */}
              <ActionForm action={setRegistrationStatusAction} className="flex flex-wrap gap-2">
                <input type="hidden" name="registrationId" value={r.id} />
                {r.status !== "paid" && (
                  <SubmitButton name="status" value="paid" className="btn btn-ghost text-xs" confirm={`Confirmar pagamento manual de ${r.userName}?`}>
                    Marcar como pago
                  </SubmitButton>
                )}
                {r.status !== "cancelled" && (
                  <SubmitButton
                    name="status"
                    value="cancelled"
                    className="btn btn-danger text-xs"
                    confirm={`Cancelar a inscrição de ${r.userName}? Se estiver numa dupla, sai dela.${r.status === "paid" ? " O estorno, se houver, é feito no Mercado Pago." : ""}`}
                  >
                    Cancelar
                  </SubmitButton>
                )}
                {r.status === "cancelled" && (
                  <SubmitButton name="status" value="pending" className="btn btn-ghost text-xs">
                    Reabrir
                  </SubmitButton>
                )}
              </ActionForm>
              {r.status !== "paid" && (
                <ActionForm action={deleteRegistrationAction}>
                  <input type="hidden" name="registrationId" value={r.id} />
                  <SubmitButton className="btn btn-ghost text-xs" pendingText="Excluindo..." confirm={`Excluir de vez a inscrição de ${r.userName}?`}>
                    Excluir
                  </SubmitButton>
                </ActionForm>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

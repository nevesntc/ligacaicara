import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/ui/action-form";
import { Avatar } from "@/components/ui/avatar";
import { PillTabs } from "@/components/ui/pill-tabs";
import { RegistrationStatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { photoUrl } from "@/lib/domain/image";
import { mpDetailLabel, mpNeedsAttention, mpStatusLabel } from "@/lib/domain/payment-status";
import { formatDateTime, formatMoney } from "@/lib/format";
import { listActiveCategoriesWithEvent } from "@/lib/services/catalog";
import { listPaymentEvents, listRegistrationsForAdmin } from "@/lib/services/registrations";
import { firstParam, withParams } from "@/lib/url";
import { deleteRegistrationAction, resyncPaymentAction, setRegistrationConfirmedAction, setRegistrationStatusAction } from "../actions";

export const metadata: Metadata = { title: "Inscritos por evento" };

const STATUSES = [
  { key: undefined, label: "Todos" },
  { key: "awaiting", label: "Pagos · conferir" },
  { key: "paid", label: "Pagos" },
  { key: "pending", label: "Aguardando pagamento" },
  { key: "refunded", label: "Reembolsados / estornados" },
  { key: "cancelled", label: "Cancelados" },
] as const;
type StatusKey = (typeof STATUSES)[number]["key"];

const SOURCE_LABEL: Record<string, string> = { webhook: "aviso do Mercado Pago", retorno: "volta do checkout", admin: "consulta no painel" };

export default async function AdminRegistrationsPage({ searchParams }: PageProps<"/admin/inscricoes">) {
  const sp = await searchParams;
  const categories = await listActiveCategoriesWithEvent();
  const events = [...new Map(categories.map((c) => [c.tournamentSlug, { id: c.tournamentId, slug: c.tournamentSlug, name: c.tournamentName }])).values()];
  const event = events.find((e) => e.slug === firstParam(sp.evento)) ?? events[0];
  const eventCategories = categories.filter((c) => c.tournamentId === event?.id);
  const categoryId = eventCategories.find((c) => c.id === firstParam(sp.categoria))?.id;
  const status = STATUSES.find((s) => s.key === firstParam(sp.status))?.key as StatusKey;
  const busca = (firstParam(sp.busca) ?? "").trim().toLowerCase().slice(0, 60);

  const all = event ? await listRegistrationsForAdmin({ tournamentId: event.id, categoryId }) : [];
  const counts = {
    awaiting: all.filter((r) => r.status === "paid" && !r.confirmedAt).length,
    paid: all.filter((r) => r.status === "paid").length,
    pending: all.filter((r) => r.status === "pending").length,
    refunded: all.filter((r) => r.status === "refunded").length,
    cancelled: all.filter((r) => r.status === "cancelled").length,
  };
  const revenue = all.filter((r) => r.status === "paid").reduce((sum, r) => sum + r.amountCents, 0);
  const regs = all.filter((r) => {
    if (status === "awaiting" ? !(r.status === "paid" && !r.confirmedAt) : status && r.status !== status) return false;
    return !busca || r.userName.toLowerCase().includes(busca) || r.userEmail.includes(busca);
  });
  const history = await listPaymentEvents(regs.map((r) => r.id));
  const filters = { evento: event?.slug, categoria: categoryId, status, busca: busca || undefined };

  const tiles = [
    { label: "Pagos", value: counts.paid, tone: "text-emerald-300", status: "paid" },
    { label: "Pagos · conferir", value: counts.awaiting, tone: "text-sky", status: "awaiting" },
    { label: "Aguardando", value: counts.pending, tone: "text-amber-300", status: "pending" },
    { label: "Devolvidos", value: counts.refunded, tone: "text-fuchsia-300", status: "refunded" },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-gold">Inscritos por evento</p>
          <h1 className="display text-4xl text-white">{event?.name ?? "Inscrições"}</h1>
        </div>
        {event && (
          <p className="rounded-xl bg-emerald-400/10 px-3 py-2 text-sm text-emerald-200">
            Arrecadado: <b className="display text-xl">{formatMoney(revenue)}</b>
          </p>
        )}
      </header>

      {events.length > 1 && (
        <PillTabs
          label="Evento"
          items={events.map((e) => ({ href: withParams("/admin/inscricoes", {}, { evento: e.slug }), label: e.name, active: e.id === event?.id }))}
        />
      )}

      {!event ? (
        <p className="card p-6 text-sky/70">
          Nenhum evento ativo com categorias. <Link href="/admin/eventos" className="text-ball underline">Crie um evento</Link>.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {tiles.map((t) => (
              <Link
                key={t.label}
                href={withParams("/admin/inscricoes", filters, { status: t.status })}
                className={`card p-4 transition hover:border-ball/40 ${status === t.status ? "border-ball/60" : ""}`}
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-sky/60">{t.label}</p>
                <p className={`display text-4xl ${t.tone}`}>{t.value}</p>
              </Link>
            ))}
          </div>

          <div className="card space-y-3 p-3">
            <form className="flex gap-2" role="search">
              <input type="hidden" name="evento" value={event.slug} />
              {categoryId && <input type="hidden" name="categoria" value={categoryId} />}
              {status && <input type="hidden" name="status" value={status} />}
              <input className="input flex-1" name="busca" defaultValue={busca} placeholder="Buscar atleta por nome ou e-mail" aria-label="Buscar atleta" />
              <button className="btn btn-primary">Buscar</button>
            </form>
            <PillTabs
              size="sm"
              label="Filtrar por situação"
              items={STATUSES.map((s) => ({
                href: withParams("/admin/inscricoes", filters, { status: s.key }),
                label: s.key ? `${s.label} (${counts[s.key]})` : `${s.label} (${all.length})`,
                active: status === s.key,
              }))}
            />
            <PillTabs
              size="sm"
              label="Filtrar por categoria"
              items={[
                { href: withParams("/admin/inscricoes", filters, { categoria: undefined }), label: "Todas as categorias", active: !categoryId },
                ...eventCategories.map((c) => ({ href: withParams("/admin/inscricoes", filters, { categoria: c.id }), label: c.name, active: c.id === categoryId })),
              ]}
            />
          </div>

          <p className="text-sm text-sky/70">{regs.length} inscrição(ões)</p>
          {regs.length === 0 && <p className="card p-6 text-center text-sky/60">Nenhuma inscrição com esses filtros.</p>}

          <ul className="space-y-3">
            {regs.map((r) => {
              const timeline = history.filter((h) => h.registrationId === r.id);
              const attention = mpNeedsAttention(r.mpStatus);
              return (
                <li key={r.id} className={`card space-y-3 p-3 sm:p-4 ${attention ? "border-fuchsia-400/40" : ""}`}>
                  <div className="flex flex-col gap-3 md:flex-row md:items-start">
                    <div className="flex min-w-0 flex-1 gap-3">
                      <Avatar player={{ name: r.userName, photoUrl: photoUrl(r.userId, r.userPhotoUpdatedAt) }} size="md" />
                      <div className="min-w-0 space-y-0.5">
                        <p className="flex flex-wrap items-center gap-2 font-bold text-white">
                          {r.userName} <RegistrationStatusBadge status={r.status} confirmed={r.confirmedAt !== null} />
                          {r.paidManually && <span className="text-[11px] font-normal text-sky/60">(baixa manual)</span>}
                        </p>
                        <p className="truncate text-sm text-sky/70">
                          {r.userEmail} {r.userPhone && `· ${r.userPhone}`}
                        </p>
                        <p className="text-sm text-sky/80">
                          <b className="text-white">{r.categoryName}</b> · {formatMoney(r.amountCents)}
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
                        </p>
                      </div>
                    </div>
                    <div className="space-y-0.5 text-sm md:w-64 md:text-right">
                      <p className="text-xs font-semibold uppercase tracking-wide text-sky/50">Mercado Pago</p>
                      {r.mpStatus ? (
                        <>
                          <p className={`font-bold ${attention ? "text-fuchsia-300" : "text-white"}`}>{mpStatusLabel(r.mpStatus)}</p>
                          {r.mpStatusDetail && <p className="text-xs text-sky/70">{mpDetailLabel(r.mpStatusDetail)}</p>}
                          <p className="text-xs text-sky/50">
                            #{r.mpPaymentId} · {formatDateTime(r.mpUpdatedAt ?? r.paidAt)}
                          </p>
                        </>
                      ) : (
                        <p className="text-xs text-sky/60">{r.paidManually ? "Pagamento registrado à mão" : "Checkout ainda não pago"}</p>
                      )}
                    </div>
                  </div>

                  {timeline.length > 0 && (
                    <details className="rounded-xl bg-abyss/50 p-3 text-sm">
                      <summary className="cursor-pointer font-semibold text-sky">Histórico do pagamento ({timeline.length})</summary>
                      <ol className="mt-2 space-y-1.5 border-l border-sky/15 pl-3">
                        {timeline.map((h) => (
                          <li key={h.id} className="text-sky/80">
                            <span className="text-xs text-sky/50">{formatDateTime(h.createdAt)}</span> ·{" "}
                            <b className="text-white">{mpStatusLabel(h.status)}</b>
                            {h.statusDetail && ` · ${mpDetailLabel(h.statusDetail)}`} · {formatMoney(h.amountCents)}
                            {h.refundedCents > 0 && ` · devolvido ${formatMoney(h.refundedCents)}`}
                            <span className="text-xs text-sky/50"> ({SOURCE_LABEL[h.source] ?? h.source})</span>
                          </li>
                        ))}
                      </ol>
                    </details>
                  )}

                  <div className="flex flex-wrap gap-2 border-t border-sky/10 pt-3 md:justify-end">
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
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

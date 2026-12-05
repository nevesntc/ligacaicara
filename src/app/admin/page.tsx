import Link from "next/link";
import { requireAdmin } from "@/lib/auth/guards";
import { CategoryStatusBadge } from "@/components/ui/status-badge";
import { mpNeedsAttention, mpStatusLabel } from "@/lib/domain/payment-status";
import { formatDateRange, formatDayMonth, formatMoney } from "@/lib/format";
import { listActiveCategoriesWithEvent, listTournaments, summarizeCategories } from "@/lib/services/catalog";
import { listRegistrationsForAdmin } from "@/lib/services/registrations";

export default async function AdminHome() {
  const admin = await requireAdmin();
  const [events, categories, regs] = await Promise.all([
    listTournaments(),
    listActiveCategoriesWithEvent().then(summarizeCategories),
    listRegistrationsForAdmin({ activeEventsOnly: true }),
  ]);
  const ordered = [...events].sort((a, b) => a.startsOn.localeCompare(b.startsOn));

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm text-sky/70">Olá, {admin.name.split(" ")[0]} 👋</p>
        <h1 className="display text-4xl text-white">Resumo</h1>
      </header>

      {ordered.length === 0 && (
        <div className="card space-y-3 p-6 text-center">
          <p className="text-sky/70">Nenhum evento ativo.</p>
          <Link href="/admin/eventos" className="btn btn-primary">
            Criar evento
          </Link>
        </div>
      )}

      {ordered.map((event) => {
        const cats = categories.filter((c) => c.tournamentId === event.id);
        const evRegs = regs.filter((r) => cats.some((c) => c.id === r.categoryId));
        const paid = evRegs.filter((r) => r.status === "paid");
        const awaiting = paid.filter((r) => !r.confirmedAt);
        const pending = evRegs.filter((r) => r.status === "pending");
        const refunded = evRegs.filter((r) => r.status === "refunded");
        const attention = evRegs.filter((r) => mpNeedsAttention(r.mpStatus));
        const noPrice = cats.filter((c) => c.priceCents === 0 && c.status === "upcoming");
        const revenue = paid.reduce((sum, r) => sum + r.amountCents, 0);
        const link = (status?: string) => `/admin/inscricoes?evento=${event.slug}${status ? `&status=${status}` : ""}`;

        const tiles = [
          { label: "Pagos", value: paid.length, tone: "text-emerald-300", href: link("paid") },
          { label: "Conferir", value: awaiting.length, tone: "text-sky", href: link("awaiting") },
          { label: "Aguardando", value: pending.length, tone: "text-amber-300", href: link("pending") },
          { label: "Devolvidos", value: refunded.length, tone: "text-fuchsia-300", href: link("refunded") },
        ];
        const todo = [
          awaiting.length > 0 && { text: `${awaiting.length} pagamento(s) para conferir`, href: link("awaiting") },
          attention.length > 0 && {
            text: `${attention.length} pagamento(s) com reembolso, estorno ou disputa: ${attention
              .slice(0, 3)
              .map((r) => `${r.userName} (${mpStatusLabel(r.mpStatus)})`)
              .join(", ")}${attention.length > 3 ? "…" : ""}`,
            href: link("refunded"),
          },
          noPrice.length > 0 && { text: `Defina o valor de: ${noPrice.map((c) => c.name).join(", ")}`, href: `/admin/eventos/${event.id}` },
        ].filter((t): t is { text: string; href: string } => !!t);

        return (
          <section key={event.id} className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-gold">{formatDateRange(event.startsOn, event.endsOn)}</p>
                <h2 className="display text-3xl text-white">{event.name}</h2>
              </div>
              <div className="flex gap-2">
                <Link href={link()} className="btn btn-ghost text-sm">
                  Ver inscritos
                </Link>
                <Link href={`/admin/eventos/${event.id}`} className="btn btn-ghost text-sm">
                  Editar evento
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              {tiles.map((t) => (
                <Link key={t.label} href={t.href} className="card p-3 transition hover:border-ball/40 sm:p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-sky/60">{t.label}</p>
                  <p className={`display text-3xl sm:text-4xl ${t.tone}`}>{t.value}</p>
                </Link>
              ))}
              <div className="card col-span-2 p-3 sm:p-4 md:col-span-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-sky/60">Arrecadado</p>
                <p className="display text-3xl text-ball sm:text-4xl">{formatMoney(revenue)}</p>
              </div>
            </div>

            {todo.length > 0 && (
              <ul className="card divide-y divide-sky/10 border-amber-300/30">
                {todo.map((t) => (
                  <li key={t.text}>
                    <Link href={t.href} className="flex items-center gap-3 p-3 text-sm text-amber-100 hover:bg-amber-300/5">
                      <span aria-hidden>⚠</span>
                      <span className="flex-1">{t.text}</span>
                      <span aria-hidden className="text-sky/40">›</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            <div className="grid gap-3 md:grid-cols-2">
              {cats.map((c) => {
                const catRegs = evRegs.filter((r) => r.categoryId === c.id);
                return (
                  <Link key={c.id} href={`/admin/categorias/${c.id}`} className="card group flex items-center gap-4 p-4 transition hover:border-ball/40">
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate text-lg font-bold text-white">{c.name}</p>
                      <p className="flex flex-wrap items-center gap-2 text-sm text-sky/70">
                        {formatDayMonth(c.day)} · {c.startTime} <CategoryStatusBadge status={c.status} />
                        {c.priceCents > 0 && <span>· {formatMoney(c.priceCents)}</span>}
                      </p>
                      <p className="text-sm text-sky/70">
                        <b className="text-emerald-300">{catRegs.filter((r) => r.status === "paid").length}</b> pagos ·{" "}
                        <b className="text-amber-300">{catRegs.filter((r) => r.status === "pending").length}</b> aguardando · {c.pairCount} duplas
                      </p>
                    </div>
                    <span className="btn btn-primary text-sm">Gerenciar</span>
                  </Link>
                );
              })}
              {cats.length === 0 && (
                <Link href={`/admin/eventos/${event.id}`} className="card p-4 text-sm text-sky/70 hover:border-ball/40">
                  Nenhuma categoria ainda. <span className="text-ball underline">Criar categoria</span>
                </Link>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

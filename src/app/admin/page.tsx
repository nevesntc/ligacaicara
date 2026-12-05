import Link from "next/link";
import { CategoryStatusBadge } from "@/components/ui/status-badge";
import { formatDayMonth, formatMoney } from "@/lib/format";
import { listActiveCategoriesWithEvent, summarizeCategories } from "@/lib/services/catalog";
import { listRegistrationsForAdmin } from "@/lib/services/registrations";

export default async function AdminHome() {
  const [categories, regs] = await Promise.all([
    listActiveCategoriesWithEvent().then(summarizeCategories),
    listRegistrationsForAdmin({ activeEventsOnly: true }),
  ]);
  const multipleEvents = new Set(categories.map((c) => c.tournamentId)).size > 1;
  const paid = regs.filter((r) => r.status === "paid");
  const pending = regs.filter((r) => r.status === "pending");
  const revenue = paid.reduce((sum, r) => sum + r.amountCents, 0);

  const stats = [
    { label: "Inscrições pagas", value: paid.length, href: "/admin/inscricoes?status=paid" },
    { label: "Aguardando pagamento", value: pending.length, href: "/admin/inscricoes?status=pending" },
    { label: "Arrecadado", value: formatMoney(revenue), href: "/admin/inscricoes?status=paid" },
  ];

  return (
    <div className="space-y-6">
      <h1 className="display text-4xl text-white">Resumo</h1>
      <div className="grid gap-3 sm:grid-cols-3">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="card p-4 hover:border-ball/40">
            <p className="text-sm text-sky/70">{s.label}</p>
            <p className="display text-4xl text-ball">{s.value}</p>
          </Link>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="display text-2xl text-white">Categorias</h2>
        {categories.length === 0 && (
          <p className="text-sky/70">
            Nenhuma categoria em eventos ativos. <Link href="/admin/eventos" className="text-ball underline">Crie um evento</Link>.
          </p>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          {categories.map((c) => {
            const catRegs = regs.filter((r) => r.categoryId === c.id);
            return (
              <Link key={c.id} href={`/admin/categorias/${c.id}`} className="card flex items-center gap-4 p-4 hover:border-ball/40">
                <div className="flex-1 space-y-1">
                  {multipleEvents && <p className="text-xs font-bold uppercase tracking-wide text-gold">{c.tournamentName}</p>}
                  <p className="text-lg font-bold text-white">{c.name}</p>
                  <p className="flex flex-wrap items-center gap-2 text-sm text-sky/70">
                    {formatDayMonth(c.day)} · {c.startTime} <CategoryStatusBadge status={c.status} />
                  </p>
                  <p className="text-sm text-sky/70">
                    {catRegs.filter((r) => r.status === "paid").length} pagos · {catRegs.filter((r) => r.status === "pending").length} pendentes ·{" "}
                    {c.pairCount} duplas
                  </p>
                  {c.priceCents === 0 && <p className="text-xs font-bold text-amber-300">⚠ Defina o valor da inscrição</p>}
                </div>
                <span className="btn btn-primary text-sm">Gerenciar</span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}

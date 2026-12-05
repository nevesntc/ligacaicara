import type { Metadata } from "next";
import Link from "next/link";
import { TournamentForm } from "@/components/admin/tournament-form";
import { formatDateRange } from "@/lib/format";
import { listCategories, listTournaments } from "@/lib/services/catalog";

export const metadata: Metadata = { title: "Eventos" };

export default async function AdminEventsPage() {
  const [events, categories] = await Promise.all([listTournaments({ includeArchived: true }), listCategories()]);
  const active = events.filter((e) => !e.archived);
  const archived = events.filter((e) => e.archived);
  const countFor = (id: string) => categories.filter((c) => c.tournamentId === id).length;

  const row = (e: (typeof events)[number]) => (
    <li key={e.id}>
      <Link href={`/admin/eventos/${e.id}`} className="card flex items-center gap-4 p-4 hover:border-ball/40">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="truncate text-lg font-bold text-white">{e.name}</p>
          <p className="text-sm text-sky/70">
            {formatDateRange(e.startsOn, e.endsOn)} · {e.location} · {e.city}
          </p>
          <p className="text-sm text-sky/70">{countFor(e.id)} categoria(s)</p>
        </div>
        <span className="btn btn-primary text-sm">Gerenciar</span>
      </Link>
    </li>
  );

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="display text-4xl text-white">Eventos</h1>
        {active.length === 0 && <p className="text-sky/70">Nenhum evento ativo. Crie um abaixo.</p>}
        <ul className="grid gap-3 md:grid-cols-2">{active.map(row)}</ul>
      </section>

      <details className="card p-4" open={events.length === 0}>
        <summary className="cursor-pointer font-bold text-ball">+ Novo evento</summary>
        <div className="mt-4">
          <TournamentForm />
        </div>
      </details>

      {archived.length > 0 && (
        <section className="space-y-3">
          <h2 className="display text-2xl text-white">Arquivados</h2>
          <p className="text-sm text-sky/70">Não aparecem no site nem nas inscrições. Os dados e pagamentos continuam guardados.</p>
          <ul className="grid gap-3 opacity-80 md:grid-cols-2">{archived.map(row)}</ul>
        </section>
      )}
    </div>
  );
}

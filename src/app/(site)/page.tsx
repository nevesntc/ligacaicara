import Image from "next/image";
import Link from "next/link";
import { CategoryStatusBadge } from "@/components/ui/status-badge";
import { PillTabs } from "@/components/ui/pill-tabs";
import { capitalize, formatDateRange, formatDayMonth, formatMoney, formatWeekday } from "@/lib/format";
import { getTournament, listCategorySummaries } from "@/lib/services/catalog";

export const dynamic = "force-dynamic";

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const { dia } = await searchParams;
  const [tournament, categories] = await Promise.all([getTournament(), listCategorySummaries()]);

  const days = [...new Set(categories.map((c) => c.day))];
  const selectedDay = typeof dia === "string" && days.includes(dia) ? dia : days[0];
  const visible = categories.filter((c) => c.day === selectedDay);

  return (
    <div className="space-y-8">
      <section className="card relative overflow-hidden p-5 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-ball/10 blur-3xl" />
        <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
          <Image src="/logo-320.webp" alt="Escudo da Liga Caiçara FTV" width={160} height={160} priority className="h-32 w-32 drop-shadow-2xl sm:h-40 sm:w-40" />
          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold">Torneio de futevôlei</p>
            <h1 className="display text-5xl leading-[0.9] text-white sm:text-6xl">
              {tournament?.name ?? "Liga Caiçara FTV"}
            </h1>
            {tournament && (
              <p className="text-lg text-sky">
                <strong className="text-ball">
                  {formatDateRange(tournament.startsOn, tournament.endsOn)}
                </strong>{" "}
                · {tournament.location} · {tournament.city}
              </p>
            )}
            <div className="flex flex-wrap justify-center gap-2 pt-1 sm:justify-start">
              <Link href="/minha-conta/inscricao" className="btn btn-primary">
                Fazer inscrição
              </Link>
              <a href="#categorias" className="btn btn-ghost">
                Ver categorias
              </a>
            </div>
          </div>
        </div>
      </section>

      <section id="categorias" className="space-y-4 scroll-mt-24">
        <h2 className="display text-3xl text-white">Categorias</h2>
        {days.length > 1 && (
          <PillTabs
            label="Dias do torneio"
            items={days.map((day) => ({
              href: `/?dia=${day}#categorias`,
              label: `${capitalize(formatWeekday(day).replace("-feira", ""))} ${formatDayMonth(day)}`,
              active: day === selectedDay,
            }))}
          />
        )}

        {visible.length === 0 && <p className="text-sky/70">Nenhuma categoria cadastrada ainda.</p>}

        <ul className="grid gap-3 sm:grid-cols-2">
          {visible.map((c) => (
            <li key={c.id}>
              <Link
                href={`/categoria/${c.slug}`}
                className="card group flex items-center gap-4 border-l-4 border-l-ball p-4 transition hover:-translate-y-0.5 hover:border-sky/30"
              >
                <span className="display w-20 shrink-0 text-3xl text-ball">{c.startTime}</span>
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="block truncate text-lg font-bold text-white">{c.name}</span>
                  <span className="flex flex-wrap items-center gap-2 text-sm text-sky/70">
                    <CategoryStatusBadge status={c.status} />
                    <span>{c.pairCount} duplas</span>
                    {c.status === "upcoming" && c.priceCents > 0 && <span>· {formatMoney(c.priceCents)} por atleta</span>}
                  </span>
                  {c.championName && <span className="block truncate font-bold text-ball">🏆 {c.championName}</span>}
                </span>
                <span aria-hidden className="text-2xl text-sky/40 transition group-hover:translate-x-1 group-hover:text-ball">
                  ›
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

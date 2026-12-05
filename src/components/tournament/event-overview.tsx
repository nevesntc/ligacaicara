import Image from "next/image";
import Link from "next/link";
import type { Tournament } from "@/lib/db/schema";
import { CategoryStatusBadge } from "@/components/ui/status-badge";
import { PillTabs } from "@/components/ui/pill-tabs";
import { capitalize, formatDateRange, formatDayMonth, formatMoney, formatWeekday } from "@/lib/format";
import type { CategorySummary } from "@/lib/services/catalog";

/** Capa do evento com as categorias por dia (página inicial e /evento/[slug]). */
export function EventOverview({
  tournament,
  categories,
  dayParam,
  basePath,
  headingLevel = "h1",
}: {
  tournament: Tournament;
  categories: CategorySummary[];
  dayParam: string | undefined;
  basePath: string;
  headingLevel?: "h1" | "h2";
}) {
  const days = [...new Set(categories.map((c) => c.day))];
  const selectedDay = dayParam && days.includes(dayParam) ? dayParam : days[0];
  const visible = categories.filter((c) => c.day === selectedDay);
  const Heading = headingLevel;
  const enrollmentOpen = categories.some((c) => c.registrationOpen && c.status === "upcoming" && c.priceCents > 0);
  const prices = categories.filter((c) => c.priceCents > 0).map((c) => c.priceCents);
  const minPrice = prices.length ? Math.min(...prices) : null;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const daysLeft = Math.round((Date.parse(tournament.startsOn) - Date.parse(today)) / 86_400_000);
  const live = today >= tournament.startsOn && today <= tournament.endsOn;
  const chips = [
    { icon: "📅", text: formatDateRange(tournament.startsOn, tournament.endsOn) },
    { icon: "📍", text: `${tournament.location} · ${tournament.city}` },
    { icon: "🏐", text: `${categories.length} categoria${categories.length === 1 ? "" : "s"}` },
    ...(minPrice ? [{ icon: "🎟️", text: `a partir de ${formatMoney(minPrice)}` }] : []),
  ];

  return (
    <div className="space-y-8">
      <section className="card relative overflow-hidden p-5 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-ball/10 blur-3xl" />
        <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
          <Image src="/logo-320.webp" alt="Escudo da Liga Caiçara FTV" width={160} height={160} priority className="h-32 w-32 drop-shadow-2xl sm:h-40 sm:w-40" />
          <div className="space-y-3">
            <p className="flex flex-wrap items-center justify-center gap-2 text-xs font-bold uppercase tracking-[0.3em] text-gold sm:justify-start">
              Torneio de futevôlei
              {live ? (
                <span className="animate-pulse rounded-full bg-ball px-2.5 py-1 tracking-wider text-navy-950">Ao vivo</span>
              ) : daysLeft > 0 ? (
                <span className="rounded-full bg-ball/15 px-2.5 py-1 tracking-wider text-ball ring-1 ring-ball/40">
                  {daysLeft === 1 ? "É amanhã!" : `Faltam ${daysLeft} dias`}
                </span>
              ) : null}
            </p>
            <Heading className="display text-5xl leading-[0.9] text-white sm:text-6xl">{tournament.name}</Heading>
            <ul className="flex flex-wrap justify-center gap-2 sm:justify-start">
              {chips.map((c) => (
                <li key={c.text} className="flex items-center gap-1.5 rounded-full bg-abyss/60 px-3 py-1.5 text-sm text-sky ring-1 ring-sky/15">
                  <span aria-hidden>{c.icon}</span>
                  {c.text}
                </li>
              ))}
            </ul>
            {tournament.description && <p className="text-sky/70">{tournament.description}</p>}
            <div className="flex flex-wrap justify-center gap-2 pt-1 sm:justify-start">
              {enrollmentOpen && (
                <Link href={`/minha-conta/inscricao?evento=${tournament.slug}`} className="btn btn-primary">
                  Fazer inscrição
                </Link>
              )}
              <a href="#categorias" className="btn btn-ghost">
                Ver categorias
              </a>
            </div>
          </div>
        </div>
      </section>

      <section id="categorias" className="scroll-mt-24 space-y-4">
        <h2 className="display text-3xl text-white">Categorias</h2>
        {days.length > 1 && (
          <PillTabs
            label="Dias do torneio"
            items={days.map((day) => ({
              href: `${basePath}?dia=${day}#categorias`,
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

      {enrollmentOpen && <HowItWorks slug={tournament.slug} />}
    </div>
  );
}

const STEPS = [
  { n: "1", title: "Crie sua conta", text: "Cadastro rápido com e-mail e senha." },
  { n: "2", title: "Escolha a categoria", text: "Indique seu parceiro(a) e pague pelo Mercado Pago: Pix, cartão ou boleto." },
  { n: "3", title: "Acompanhe os jogos", text: "Grupos, chave e resultados ao vivo aqui no site." },
];

function HowItWorks({ slug }: { slug: string }) {
  return (
    <section className="space-y-4">
      <h2 className="display text-3xl text-white">Como participar</h2>
      <ol className="grid gap-3 sm:grid-cols-3">
        {STEPS.map((s) => (
          <li key={s.n} className="card flex gap-3 p-4">
            <span className="display flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ball text-2xl text-navy-950">{s.n}</span>
            <span className="space-y-0.5">
              <span className="block font-bold text-white">{s.title}</span>
              <span className="block text-sm text-sky/70">{s.text}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="text-center sm:text-left">
        <Link href={`/minha-conta/inscricao?evento=${slug}`} className="btn btn-primary">
          Quero me inscrever
        </Link>
      </div>
    </section>
  );
}

/** Lista compacta de outros eventos (página inicial). */
export function OtherEvents({ events }: { events: Tournament[] }) {
  if (events.length === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="display text-3xl text-white">Outros eventos</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {events.map((e) => (
          <li key={e.id}>
            <Link href={`/evento/${e.slug}`} className="card group flex items-center gap-4 p-4 transition hover:-translate-y-0.5 hover:border-sky/30">
              <span className="min-w-0 flex-1 space-y-1">
                <span className="block truncate text-lg font-bold text-white">{e.name}</span>
                <span className="block text-sm text-sky/70">
                  {formatDateRange(e.startsOn, e.endsOn)} · {e.city}
                </span>
              </span>
              <span aria-hidden className="text-2xl text-sky/40 transition group-hover:translate-x-1 group-hover:text-ball">
                ›
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

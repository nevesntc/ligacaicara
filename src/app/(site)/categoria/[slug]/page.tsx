import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BracketView } from "@/components/tournament/bracket-view";
import { GamesTab } from "@/components/tournament/games-tab";
import { GroupsTab } from "@/components/tournament/groups-tab";
import { PairsTable } from "@/components/tournament/pairs-table";
import { PlacementsList } from "@/components/tournament/placements-list";
import { Podium } from "@/components/tournament/podium";
import { PillTabs } from "@/components/ui/pill-tabs";
import { CategoryStatusBadge } from "@/components/ui/status-badge";
import { capitalize, formatDayMonth, formatWeekday } from "@/lib/format";
import { loadCategoryBoard } from "@/lib/services/board";
import { getCategoryBySlug, getTournamentById } from "@/lib/services/catalog";
import { firstParam, withParams } from "@/lib/url";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "grupos", label: "Grupos" },
  { key: "chave", label: "Chave" },
  { key: "jogos", label: "Jogos" },
  { key: "duplas", label: "Duplas" },
  { key: "classificacao", label: "Classificação" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export async function generateMetadata({ params }: PageProps<"/categoria/[slug]">): Promise<Metadata> {
  const category = await getCategoryBySlug((await params).slug);
  return { title: category?.name ?? "Categoria" };
}

export default async function CategoryPage({ params, searchParams }: PageProps<"/categoria/[slug]">) {
  const { slug } = await params;
  const sp = await searchParams;
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();
  const [board, event] = await Promise.all([loadCategoryBoard(category.id), getTournamentById(category.tournamentId)]);
  if (!board) notFound();
  const eventHref = event && !event.archived ? `/evento/${event.slug}#categorias` : "/";

  const filters = {
    aba: firstParam(sp.aba),
    grupo: firstParam(sp.grupo),
    fase: firstParam(sp.fase),
    status: firstParam(sp.status),
  };
  const defaultTab: TabKey = board.groups.length > 0 ? "grupos" : "jogos";
  const tab: TabKey = TABS.some((t) => t.key === filters.aba) ? (filters.aba as TabKey) : defaultTab;
  const path = `/categoria/${slug}`;

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          {event && <p className="text-xs font-bold uppercase tracking-[0.2em] text-gold">{event.name}</p>}
          <h1 className="display text-4xl leading-none text-white sm:text-5xl">{category.name}</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sky/70">
            <span>
              {capitalize(formatWeekday(category.day))} {formatDayMonth(category.day)} · {category.startTime}
            </span>
            <CategoryStatusBadge status={category.status} />
          </p>
        </div>
        <Link href={eventHref} className="btn btn-ghost shrink-0 px-3 py-2 text-sm">
          ← Categorias
        </Link>
      </div>

      {tab !== "classificacao" && <Podium board={board} />}

      <PillTabs
        label="Seções da categoria"
        items={TABS.map((t) => ({ href: withParams(path, {}, { aba: t.key }), label: t.label, active: t.key === tab }))}
      />

      {tab === "grupos" && <GroupsTab board={board} path={path} filters={filters} />}
      {tab === "chave" && <BracketView board={board} />}
      {tab === "jogos" && <GamesTab board={board} path={path} filters={filters} />}
      {tab === "duplas" && <PairsTable board={board} />}
      {tab === "classificacao" && <PlacementsList board={board} />}
    </div>
  );
}

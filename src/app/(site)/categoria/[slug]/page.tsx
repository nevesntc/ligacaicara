import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BracketView } from "@/components/tournament/bracket-view";
import {
  type CategoryTab,
  isCategoryTab,
} from "@/components/tournament/category-tabs";
import { CategoryView } from "@/components/tournament/category-view";
import { GamesTab } from "@/components/tournament/games-tab";
import { GroupsTab } from "@/components/tournament/groups-tab";
import { PairsTable } from "@/components/tournament/pairs-table";
import { PlacementsList } from "@/components/tournament/placements-list";
import { Podium } from "@/components/tournament/podium";
import { CategoryStatusBadge } from "@/components/ui/status-badge";
import { capitalize, formatDayMonth, formatWeekday } from "@/lib/format";
import { loadCategoryBoard } from "@/lib/services/board";
import { getCategoryBySlug, getTournamentById } from "@/lib/services/catalog";
import { firstParam } from "@/lib/url";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/categoria/[slug]">): Promise<Metadata> {
  const category = await getCategoryBySlug((await params).slug);
  return { title: category?.name ?? "Categoria" };
}

export default async function CategoryPage({
  params,
  searchParams,
}: PageProps<"/categoria/[slug]">) {
  const { slug } = await params;
  const sp = await searchParams;
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();
  const [board, event] = await Promise.all([
    loadCategoryBoard(category.id),
    getTournamentById(category.tournamentId),
  ]);
  if (!board) notFound();
  const eventHref =
    event && !event.archived ? `/evento/${event.slug}#categorias` : "/";

  // Aba e filtros só definem o estado inicial; depois tudo troca no navegador, sem nova requisição.
  const aba = firstParam(sp.aba);
  const defaultTab: CategoryTab = board.groups.length > 0 ? "grupos" : "jogos";
  const initial = {
    aba: isCategoryTab(aba) ? aba : defaultTab,
    grupo: firstParam(sp.grupo),
    fase: firstParam(sp.fase),
    status: firstParam(sp.status),
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          {event && (
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-gold">
              {event.name}
            </p>
          )}
          <h1 className="display text-4xl leading-none text-white sm:text-5xl">
            {category.name}
          </h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sky/70">
            <span>
              {capitalize(formatWeekday(category.day))}{" "}
              {formatDayMonth(category.day)} · {category.startTime}
            </span>
            <CategoryStatusBadge status={category.status} />
          </p>
        </div>
        <Link
          href={eventHref}
          className="btn btn-ghost shrink-0 px-3 py-2 text-sm"
        >
          ← Categorias
        </Link>
      </div>

      <CategoryView
        initial={initial}
        podium={<Podium board={board} />}
        panels={{
          grupos: <GroupsTab board={board} />,
          chave: <BracketView board={board} />,
          jogos: <GamesTab board={board} />,
          duplas: <PairsTable board={board} />,
          classificacao: <PlacementsList board={board} />,
        }}
      />
    </div>
  );
}

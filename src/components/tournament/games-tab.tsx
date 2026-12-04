import { PillTabs } from "@/components/ui/pill-tabs";
import type { Match } from "@/lib/db/schema";
import { PHASE_LABEL, type Phase } from "@/lib/domain/types";
import type { CategoryBoard } from "@/lib/services/board";
import { withParams } from "@/lib/url";
import { MatchCard } from "./match-card";

interface Props {
  board: CategoryBoard;
  path: string;
  filters: Record<string, string | undefined>;
}

const STATUS_FILTERS = [
  { key: undefined, label: "Todos" },
  { key: "ao-vivo", label: "Ao vivo" },
  { key: "proximos", label: "Próximos" },
  { key: "finalizados", label: "Finalizados" },
] as const;

const matchesStatus = (m: Match, filter: string | undefined) =>
  !filter ||
  (filter === "ao-vivo" && m.status === "live") ||
  (filter === "proximos" && m.status === "scheduled") ||
  (filter === "finalizados" && m.status === "finished");

/** Aba "Jogos": todos os jogos com filtros por fase, grupo e situação. */
export function GamesTab({ board, path, filters }: Props) {
  const { fase, grupo, status } = filters;
  const visible = board.matches.filter((m) => {
    if (fase === "grupos" && m.phase !== "group") return false;
    if (fase === "mata-mata" && m.phase === "group") return false;
    if (grupo && m.phase === "group" && board.groups.find((g) => g.id === m.groupId)?.name !== grupo) return false;
    if (grupo && m.phase !== "group") return false;
    return matchesStatus(m, status);
  });

  const sections = new Map<string, Match[]>();
  for (const m of visible) {
    const key = m.phase === "group" ? `Grupo ${board.groups.find((g) => g.id === m.groupId)?.name ?? ""} · Rodada ${m.round ?? "-"}` : PHASE_LABEL[m.phase as Phase];
    sections.set(key, [...(sections.get(key) ?? []), m]);
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <PillTabs
          size="sm"
          label="Filtrar por fase"
          items={[
            { href: withParams(path, filters, { fase: undefined, grupo: undefined }), label: "Todas as fases", active: !fase },
            { href: withParams(path, filters, { fase: "grupos" }), label: "Fase de grupos", active: fase === "grupos" },
            { href: withParams(path, filters, { fase: "mata-mata", grupo: undefined }), label: "Mata-mata", active: fase === "mata-mata" },
          ]}
        />
        {fase === "grupos" && board.groups.length > 1 && (
          <PillTabs
            size="sm"
            label="Filtrar por grupo"
            items={[
              { href: withParams(path, filters, { grupo: undefined }), label: "Todos os grupos", active: !grupo },
              ...board.groups.map((g) => ({ href: withParams(path, filters, { grupo: g.name }), label: `Grupo ${g.name}`, active: grupo === g.name })),
            ]}
          />
        )}
        <PillTabs
          size="sm"
          label="Filtrar por situação"
          items={STATUS_FILTERS.map((s) => ({ href: withParams(path, filters, { status: s.key }), label: s.label, active: status === s.key }))}
        />
      </div>

      {visible.length === 0 && <p className="card p-6 text-center text-sky/70">Nenhum jogo encontrado com esses filtros.</p>}

      {[...sections.entries()].map(([title, list]) => (
        <section key={title} className="space-y-2">
          <h3 className="display border-b border-sky/10 pb-1 text-lg text-ball">{title}</h3>
          <div className="grid gap-2 md:grid-cols-2">
            {list.map((m) => (
              <MatchCard key={m.id} match={m} pairsById={board.pairsById} players={board.players} pointsToWin={board.category.pointsToWin} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

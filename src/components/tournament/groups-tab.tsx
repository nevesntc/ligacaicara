import { PillTabs } from "@/components/ui/pill-tabs";
import { roundsOf } from "@/lib/domain/rounds";
import type { CategoryBoard } from "@/lib/services/board";
import { withParams } from "@/lib/url";
import { MatchCard } from "./match-card";
import { StandingsTable } from "./standings-table";

interface Props {
  board: CategoryBoard;
  path: string;
  filters: Record<string, string | undefined>;
}

/** Aba "Grupos": filtro por grupo, tabela e jogos de cada rodada. */
export function GroupsTab({ board, path, filters }: Props) {
  if (board.groups.length === 0) {
    return <p className="card p-6 text-center text-sky/70">Os grupos ainda não foram sorteados.</p>;
  }
  const selected = board.standings.filter((s) => !filters.grupo || s.group.name === filters.grupo);

  return (
    <div className="space-y-6">
      {board.groups.length > 1 && (
        <PillTabs
          size="sm"
          label="Filtrar por grupo"
          items={[
            { href: withParams(path, filters, { grupo: undefined }), label: "Todos", active: !filters.grupo },
            ...board.groups.map((g) => ({
              href: withParams(path, filters, { grupo: g.name }),
              label: `Grupo ${g.name}`,
              active: filters.grupo === g.name,
            })),
          ]}
        />
      )}

      {selected.map((standings) => {
        const groupMatches = board.matches.filter((m) => m.phase === "group" && m.groupId === standings.group.id);
        const groupPairs = board.pairs.filter((p) => p.groupId === standings.group.id);
        return (
          <section key={standings.group.id} className="space-y-3">
            <h2 className="display text-3xl text-ball">Grupo {standings.group.name}</h2>
            <StandingsTable standings={standings} players={board.players} />
            {roundsOf(groupMatches, groupPairs).map((round) => (
              <div key={round.round} className="space-y-2">
                <div className="flex items-baseline justify-between gap-2 border-b border-sky/10 pb-1">
                  <h3 className="display text-lg text-ball">Rodada {round.round}</h3>
                  {round.resting.length > 0 && (
                    <span className="truncate text-xs text-sky/60">Descansa: {round.resting.map((p) => p.name).join(", ")}</span>
                  )}
                </div>
                <div className="grid gap-2 md:grid-cols-2">
                  {round.matches.map((m) => (
                    <MatchCard key={m.id} match={m} pairsById={board.pairsById} players={board.players} pointsToWin={board.category.pointsToWin} />
                  ))}
                </div>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}

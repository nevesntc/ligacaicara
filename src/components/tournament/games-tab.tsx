import { PHASE_LABEL, type Phase } from "@/lib/domain/types";
import type { CategoryBoard } from "@/lib/services/board";
import { GamesFilter } from "./category-filters";
import { MatchCard } from "./match-card";

/** Aba "Jogos": todos os jogos já renderizados; fase, grupo e situação são filtrados no navegador. */
export function GamesTab({ board }: { board: CategoryBoard }) {
  const groupName = new Map(board.groups.map((g) => [g.id, g.name]));
  const games = board.matches.map((m) => {
    const group =
      m.phase === "group" && m.groupId ? groupName.get(m.groupId) : undefined;
    return {
      id: m.id,
      phase: m.phase,
      group,
      status: m.status,
      section:
        m.phase === "group"
          ? `Grupo ${group ?? ""} · Rodada ${m.round ?? "-"}`
          : PHASE_LABEL[m.phase as Phase],
      node: (
        <MatchCard
          match={m}
          pairsById={board.pairsById}
          players={board.players}
          pointsToWin={board.category.pointsToWin}
        />
      ),
    };
  });

  return <GamesFilter games={games} groups={board.groups.map((g) => g.name)} />;
}

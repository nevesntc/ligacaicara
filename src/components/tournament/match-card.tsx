import { PairAvatars } from "@/components/ui/avatar";
import type { Match, Pair } from "@/lib/db/schema";
import type { PlayerInfo } from "@/lib/domain/types";

interface Props {
  match: Match;
  pairsById: Map<string, Pair>;
  pointsToWin: number;
  /** Fotos dos atletas; omitido no chaveamento (versão compacta). */
  players?: Map<string, PlayerInfo[]>;
  compact?: boolean;
}

/** Cartão de um jogo: número, as duas duplas, placar e destaque amarelo para quem venceu. */
export function MatchCard({ match, pairsById, pointsToWin, players, compact = false }: Props) {
  const sides = [
    { pairId: match.pairAId, source: match.sourceA, score: match.scoreA },
    { pairId: match.pairBId, source: match.sourceB, score: match.scoreB },
  ];
  const finished = match.status === "finished";

  return (
    <article
      className={`flex items-stretch overflow-hidden rounded-xl border bg-navy-950/70 ${
        match.status === "live" ? "border-ball/60 shadow-[0_0_18px_-6px_rgba(247,233,27,0.6)]" : "border-sky/10"
      }`}
      aria-label={`Jogo ${match.number}`}
    >
      <div className="flex w-11 shrink-0 flex-col items-center justify-center border-r border-sky/10 bg-navy-900/60 py-2">
        <span className="display text-xl leading-none text-white">{match.number}</span>
        <span className="mt-0.5 text-[10px] font-semibold text-sky/50">{pointsToWin}</span>
      </div>
      <div className="min-w-0 flex-1 divide-y divide-sky/5">
        {sides.map((side, i) => {
          const pair = side.pairId ? pairsById.get(side.pairId) : undefined;
          const won = finished && side.pairId !== null && side.pairId === match.winnerPairId;
          const lost = finished && !won;
          return (
            <div
              key={i}
              className={`flex items-center gap-2 pl-2.5 ${compact ? "min-h-9" : "min-h-11"} ${won ? "bg-gradient-to-r from-ball/15 to-transparent" : ""}`}
            >
              <span className="w-7 shrink-0 text-[11px] font-bold text-sky/50">{pair?.seed ?? ""}</span>
              {players && pair && !compact && (
                <span className={lost ? "opacity-50" : ""}>
                  <PairAvatars players={players.get(pair.id) ?? []} size="xs" />
                </span>
              )}
              <span
                className={`min-w-0 flex-1 truncate ${compact ? "text-[13px]" : "text-[15px]"} ${
                  won ? "font-bold text-ball" : lost ? "text-sky/60" : pair ? "text-white" : "italic text-sky/40"
                }`}
              >
                {pair?.name ?? side.source ?? "A definir"}
              </span>
              <span
                className={`flex w-10 shrink-0 items-center justify-center self-stretch font-display text-lg font-bold ${
                  won ? "bg-ball text-navy-950" : "text-sky/60"
                }`}
              >
                {side.score ?? ""}
              </span>
            </div>
          );
        })}
      </div>
      {(match.scheduledTime || match.court || match.status === "live") && !compact && (
        <div className="hidden w-20 shrink-0 flex-col items-center justify-center border-l border-sky/10 text-center text-[11px] text-sky/60 sm:flex">
          {match.status === "live" ? <span className="font-bold text-ball">AO VIVO</span> : match.scheduledTime}
          {match.court && <span>Quadra {match.court}</span>}
        </div>
      )}
    </article>
  );
}

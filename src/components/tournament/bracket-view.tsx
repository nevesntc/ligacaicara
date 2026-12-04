import type { Match } from "@/lib/db/schema";
import { PHASE_LABEL, type Phase } from "@/lib/domain/types";
import type { CategoryBoard } from "@/lib/services/board";
import { BracketZoom } from "./bracket-zoom";
import { MatchCard } from "./match-card";

const COLUMN_ORDER: Phase[] = ["round_of_16", "quarterfinal", "semifinal", "final"];

/** Chaveamento do mata-mata em colunas, com linhas ligando cada jogo ao próximo. */
export function BracketView({ board }: { board: CategoryBoard }) {
  const knockout = board.matches.filter((m) => m.phase !== "group");
  if (knockout.length === 0) {
    return <p className="card p-6 text-center text-sky/70">O chaveamento do mata-mata ainda não foi definido.</p>;
  }

  const columns = COLUMN_ORDER.map((phase) => ({
    phase,
    matches: knockout.filter((m) => m.phase === phase).sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0)),
  })).filter((c) => c.matches.length > 0);
  const third = knockout.find((m) => m.phase === "third_place");

  const card = (m: Match) => (
    <div className="w-[230px]">
      <MatchCard match={m} pairsById={board.pairsById} pointsToWin={board.category.pointsToWin} compact />
    </div>
  );

  return (
    <BracketZoom>
      <div className="flex gap-6 p-1">
        {columns.map((column, ci) => {
          const isLast = ci === columns.length - 1;
          const blocks: Match[][] = [];
          for (let i = 0; i < column.matches.length; i += isLast ? 1 : 2) {
            blocks.push(column.matches.slice(i, i + (isLast ? 1 : 2)));
          }
          return (
            <div key={column.phase} className="flex flex-col">
              <h3 className="mb-3 border-b border-sky/10 pb-1.5 text-center text-[11px] font-bold uppercase tracking-widest text-sky/60">
                {PHASE_LABEL[column.phase]}
              </h3>
              <div className="flex flex-1 flex-col justify-around gap-4">
                {blocks.map((block, bi) => (
                  <div key={bi} className="relative flex flex-1 flex-col justify-around gap-4">
                    {block.map((m) => (
                      <div key={m.id} className="relative flex flex-1 items-center">
                        {ci > 0 && <span aria-hidden className="absolute -left-3 top-1/2 w-3 border-t border-gold/50" />}
                        {card(m)}
                      </div>
                    ))}
                    {!isLast && block.length === 2 && (
                      <span aria-hidden className="absolute -right-3 top-1/4 bottom-1/4 w-3 rounded-r border-y border-r border-gold/50" />
                    )}
                  </div>
                ))}
                {isLast && third && (
                  <div className="mt-2">
                    <h3 className="mb-2 text-center text-[11px] font-bold uppercase tracking-widest text-sky/60">{PHASE_LABEL.third_place}</h3>
                    {card(third)}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </BracketZoom>
  );
}

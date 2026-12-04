import { PairAvatars } from "@/components/ui/avatar";
import type { CategoryBoard } from "@/lib/services/board";
import { Podium } from "./podium";

/** Classificação final da categoria (1º ao último). */
export function PlacementsList({ board }: { board: CategoryBoard }) {
  if (board.placements.length === 0) {
    return <p className="card p-6 text-center text-sky/70">A classificação aparece quando as duplas forem definidas.</p>;
  }
  return (
    <div className="space-y-4">
      <Podium board={board} />
      <ol className="space-y-2">
        {board.placements.map((p) => (
          <li
            key={p.pair.id}
            className={`card flex items-center gap-3 px-4 py-3 ${p.podium ? "border-ball/50 shadow-[0_0_24px_-12px_rgba(247,233,27,0.8)]" : ""}`}
          >
            <span className="display w-10 text-2xl text-ball">{p.position}º</span>
            <PairAvatars players={board.players.get(p.pair.id) ?? []} size="md" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-white">{p.pair.name}</span>
              <span className={`display block text-sm ${p.podium ? "text-ball" : "text-sky/60"}`}>{p.label}</span>
            </span>
            {p.pair.seed && <span className="rounded bg-navy-800 px-1.5 py-0.5 text-[11px] font-bold text-sky/80">{p.pair.seed}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

import { PairAvatars } from "@/components/ui/avatar";
import type { CategoryBoard } from "@/lib/services/board";

/** Lista de duplas com seed, campanha (V-D) e situação na categoria. */
export function PairsTable({ board }: { board: CategoryBoard }) {
  if (board.pairs.length === 0) {
    return <p className="card p-6 text-center text-sky/70">As duplas ainda não foram definidas.</p>;
  }
  const status = new Map(board.placements.map((p) => [p.pair.id, p]));
  const sorted = [...board.pairs].sort((a, b) => (a.seed ?? "zz").localeCompare(b.seed ?? "zz", "pt-BR", { numeric: true }));

  return (
    <div className="card overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-navy-950/60 text-[11px] uppercase tracking-wider text-sky/60">
          <tr>
            <th className="w-14 py-2 pl-3 text-left">Seed</th>
            <th className="text-left">Dupla</th>
            <th className="w-12 text-center">V-D</th>
            <th className="w-32 pr-3 text-left sm:w-44">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-sky/5">
          {sorted.map((pair) => {
            const rec = board.record.get(pair.id) ?? { wins: 0, losses: 0 };
            const st = status.get(pair.id);
            return (
              <tr key={pair.id}>
                <td className="py-2.5 pl-3">
                  <span className="rounded bg-navy-800 px-1.5 py-0.5 text-[11px] font-bold text-sky/80">{pair.seed ?? "—"}</span>
                </td>
                <td className="py-2 font-medium text-white">
                  <span className="flex items-center gap-2">
                    <PairAvatars players={board.players.get(pair.id) ?? []} size="sm" />
                    <span>{pair.name}</span>
                  </span>
                </td>
                <td className="text-center font-semibold">
                  {rec.wins}-{rec.losses}
                </td>
                <td className={`py-2 pr-3 text-xs ${st?.podium ? "font-bold text-ball" : "text-sky/60"}`}>{st?.label ?? "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

import { PairAvatars } from "@/components/ui/avatar";
import type { PlayerInfo } from "@/lib/domain/types";
import type { GroupStandings } from "@/lib/services/board";

/** Tabela de um grupo (J, V, D, PF, PS, saldo) com posição destacada e próximo confronto. */
export function StandingsTable({ standings, players }: { standings: GroupStandings; players: Map<string, PlayerInfo[]> }) {
  return (
    <div className="card overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-navy-950/60 text-[11px] uppercase tracking-wider text-sky/60">
          <tr>
            <th className="w-9 py-2 pl-3 text-left">#</th>
            <th className="py-2 text-left">Dupla</th>
            <th className="w-7 text-center">J</th>
            <th className="w-7 text-center">V</th>
            <th className="w-7 text-center">D</th>
            <th className="hidden w-9 text-center sm:table-cell">PF</th>
            <th className="hidden w-9 text-center sm:table-cell">PS</th>
            <th className="w-12 pr-3 text-right">Saldo</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-sky/5">
          {standings.rows.map((row) => {
            const info = row.note ?? row.qualifierNote ?? (row.eliminated ? "Eliminada" : null);
            return (
              <tr key={row.pair.id} className={row.eliminated ? "text-sky/45" : ""}>
                <td className="py-2.5 pl-3 align-middle">
                  <span className={`display text-lg ${row.eliminated ? "text-sky/40" : "text-ball"}`}>{row.position}º</span>
                </td>
                <td className="py-2 pr-1">
                  <span className={`flex items-center gap-2 ${row.eliminated ? "opacity-60" : ""}`}>
                    <PairAvatars players={players.get(row.pair.id) ?? []} size="xs" />
                    <span className="min-w-0">
                      <span className={`block font-semibold leading-tight ${row.eliminated ? "" : "text-white"}`}>{row.pair.name}</span>
                      {info && <span className="block text-[10px] font-semibold uppercase tracking-wide text-sky/50">{info}</span>}
                    </span>
                  </span>
                </td>
                <td className="text-center">{row.played}</td>
                <td className={`text-center font-bold ${row.eliminated ? "" : "text-white"}`}>{row.wins}</td>
                <td className="text-center">{row.losses}</td>
                <td className="hidden text-center text-sky/70 sm:table-cell">{row.pointsFor}</td>
                <td className="hidden text-center text-sky/70 sm:table-cell">{row.pointsAgainst}</td>
                <td className={`pr-3 text-right font-bold ${row.balance > 0 ? "text-emerald-300" : row.balance < 0 ? "text-red-300" : ""}`}>
                  {row.balance > 0 ? `+${row.balance}` : row.balance}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

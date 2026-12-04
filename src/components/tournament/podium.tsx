import { PairAvatars } from "@/components/ui/avatar";
import type { CategoryBoard } from "@/lib/services/board";

/** Quadro de campeões (aparece quando a categoria tem campeã definida). */
export function Podium({ board }: { board: CategoryBoard }) {
  const { first, second, third, fourth } = board.podium;
  if (!first) return null;
  return (
    <section className="relative overflow-hidden rounded-2xl border border-gold/50 bg-gradient-to-br from-navy-800 via-navy-900 to-abyss p-5 text-center shadow-[0_10px_40px_-15px_rgba(201,160,74,0.6)]">
      <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-48 w-72 rounded-full bg-ball/15 blur-3xl" />
      <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold">🏆 Campeões · {board.category.name}</p>
      <div className="mt-3 flex justify-center">
        <span className="rounded-full p-1 ring-2 ring-gold/70">
          <PairAvatars players={board.players.get(first.id) ?? []} size="md" />
        </span>
      </div>
      <p className="display mt-1 text-4xl leading-none text-white sm:text-5xl">{first.name}</p>
      <div className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-1 text-sky">
        {second && (
          <span>
            <b className="text-ball">2º</b> {second.name}
          </span>
        )}
        {third && (
          <span>
            <b className="text-ball">3º</b> {third.name}
          </span>
        )}
        {fourth && (
          <span>
            <b className="text-ball">4º</b> {fourth.name}
          </span>
        )}
      </div>
    </section>
  );
}

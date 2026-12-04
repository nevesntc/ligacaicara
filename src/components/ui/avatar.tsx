import { initials } from "@/lib/domain/image";
import type { PlayerInfo } from "@/lib/domain/types";

const SIZES = { xs: "h-6 w-6 text-[9px]", sm: "h-8 w-8 text-[11px]", md: "h-11 w-11 text-sm", lg: "h-24 w-24 text-3xl" } as const;
type Size = keyof typeof SIZES;

/** Foto redonda do atleta; sem foto, mostra as iniciais. */
export function Avatar({ player, size = "sm", className = "" }: { player: PlayerInfo; size?: Size; className?: string }) {
  const base = `${SIZES[size]} shrink-0 rounded-full ring-2 ring-navy-950 ${className}`;
  if (player.photoUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- imagem pequena servida pela própria API, já otimizada no upload
    return <img src={player.photoUrl} alt={player.name} loading="lazy" decoding="async" className={`${base} object-cover`} />;
  }
  return (
    <span aria-hidden className={`${base} inline-flex items-center justify-center bg-gradient-to-br from-navy-700 to-ocean font-bold text-sky`}>
      {initials(player.name)}
    </span>
  );
}

/** As duas bolinhas da dupla, sobrepostas. */
export function PairAvatars({ players, size = "sm" }: { players: PlayerInfo[]; size?: Size }) {
  if (players.length === 0) return null;
  return (
    <span className="flex shrink-0 -space-x-2" aria-hidden>
      {players.slice(0, 2).map((p, i) => (
        <Avatar key={i} player={p} size={size} />
      ))}
    </span>
  );
}

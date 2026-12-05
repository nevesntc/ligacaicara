/**
 * Tipos de domínio puros (sem dependência de banco ou framework),
 * usados pelas regras de classificação, chaveamento e tabelas.
 */
export type Phase = "group" | "round_of_16" | "quarterfinal" | "semifinal" | "third_place" | "final";

export interface MatchResult {
  id: string;
  number: number;
  phase: Phase;
  groupId: string | null;
  slot: number | null;
  pairAId: string | null;
  pairBId: string | null;
  scoreA: number | null;
  scoreB: number | null;
  winnerPairId: string | null;
  status: "scheduled" | "live" | "finished";
}

export interface PairRef {
  id: string;
  name: string;
  seed: string | null;
  groupId: string | null;
}

export const KNOCKOUT_PHASES: Phase[] = ["round_of_16", "quarterfinal", "semifinal", "third_place", "final"];

export const PHASE_LABEL: Record<Phase, string> = {
  group: "Fase de grupos",
  round_of_16: "Oitavas de final",
  quarterfinal: "Quartas de final",
  semifinal: "Semifinal",
  third_place: "Disputa de 3º lugar",
  final: "Final",
};

export const PHASE_SHORT: Record<Phase, string> = {
  group: "Grupos",
  round_of_16: "Oitavas",
  quarterfinal: "Quartas",
  semifinal: "Semi",
  third_place: "3º lugar",
  final: "Final",
};

export function isFinished(match: MatchResult): boolean {
  return match.status === "finished" && match.winnerPairId !== null;
}

export function loserOf(match: MatchResult): string | null {
  if (!isFinished(match)) return null;
  return match.winnerPairId === match.pairAId ? match.pairBId : match.pairAId;
}

/** Atleta exibido nas bolinhas da dupla. */
export interface PlayerInfo {
  name: string;
  photoUrl: string | null;
  /** Situação da inscrição do atleta (só no painel; ausente em dupla avulsa). */
  paymentStatus?: "pending" | "paid" | "cancelled" | "refunded";
}

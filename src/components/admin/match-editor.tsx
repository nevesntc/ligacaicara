import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { Match, Pair } from "@/lib/db/schema";
import { PHASE_SHORT } from "@/lib/domain/types";
import { deleteMatchAction, updateMatchAction } from "@/app/admin/actions";
import { Select } from "./fields";

/** Edição completa de um jogo: duplas, placar, vencedor, situação, horário e quadra. */
export function MatchEditor({ match, pairs, groupName }: { match: Match; pairs: Pair[]; groupName?: string }) {
  const options = pairs.map((p) => ({ value: p.id, label: `${p.seed ? `${p.seed} · ` : ""}${p.name}` }));
  const finished = match.status === "finished";
  const title = match.phase === "group" ? `Grupo ${groupName ?? "?"} · R${match.round ?? "-"}` : PHASE_SHORT[match.phase];

  return (
    <div className={`card p-3 ${finished ? "border-emerald-400/20" : match.status === "live" ? "border-ball/50" : ""}`}>
      <ActionForm action={updateMatchAction} className="space-y-2">
        <input type="hidden" name="matchId" value={match.id} />
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-white">
            J{match.number} <span className="font-normal text-sky/60">· {title}</span>
          </span>
          {finished && <span className="font-bold text-emerald-300">Finalizado</span>}
        </div>
        <div className="grid grid-cols-[1fr_4rem] gap-2">
          <Select name="pairAId" defaultValue={match.pairAId} options={options} placeholder={match.sourceA ?? "— Dupla A —"} className="py-2 text-sm" />
          <input className="input py-2 text-center text-lg font-bold" name="scoreA" type="number" min={0} max={99} defaultValue={match.scoreA ?? ""} aria-label="Placar A" />
          <Select name="pairBId" defaultValue={match.pairBId} options={options} placeholder={match.sourceB ?? "— Dupla B —"} className="py-2 text-sm" />
          <input className="input py-2 text-center text-lg font-bold" name="scoreB" type="number" min={0} max={99} defaultValue={match.scoreB ?? ""} aria-label="Placar B" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Select
            name="status"
            defaultValue={match.status}
            className="py-2 text-sm"
            options={[
              { value: "scheduled", label: "Agendado" },
              { value: "live", label: "Ao vivo" },
              { value: "finished", label: "Finalizado" },
            ]}
          />
          <Select
            name="winner"
            defaultValue="auto"
            className="py-2 text-sm"
            options={[
              { value: "auto", label: "Vencedor pelo placar" },
              { value: "a", label: "Vence dupla A (W.O.)" },
              { value: "b", label: "Vence dupla B (W.O.)" },
              { value: "none", label: "Sem vencedor" },
            ]}
          />
          <input className="input py-2 text-sm" name="scheduledTime" defaultValue={match.scheduledTime ?? ""} placeholder="Horário" aria-label="Horário" />
          <input className="input py-2 text-sm" name="court" defaultValue={match.court ?? ""} placeholder="Quadra" aria-label="Quadra" />
        </div>
        <SubmitButton className="btn btn-primary w-full py-2 text-sm">Salvar jogo</SubmitButton>
      </ActionForm>
      <ActionForm action={deleteMatchAction} className="mt-1 text-right">
        <input type="hidden" name="matchId" value={match.id} />
        <SubmitButton className="text-xs text-red-300/80 underline" pendingText="Removendo..." confirm={`Remover o jogo ${match.number}?`}>
          remover jogo
        </SubmitButton>
      </ActionForm>
    </div>
  );
}

import { PairAvatars } from "@/components/ui/avatar";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { CategoryBoard } from "@/lib/services/board";
import type { SimCandidate } from "@/lib/services/simulation";
import { copyRealPairsAction, createSimulationPairAction, deletePairAction, resetSimulationAction, updatePairAction } from "@/app/admin/actions";
import { Field, Select } from "../fields";

const STATUS_LABEL: Record<NonNullable<SimCandidate["status"]>, string> = {
  paid: "pago",
  pending: "inscrito, não pago",
  cancelled: "inscrição cancelada",
  refunded: "reembolsado",
};

/**
 * Etapa 1 da simulação: duplas com QUALQUER atleta cadastrado, pago ou não.
 * Nada daqui gera inscrição, cobrança ou aparece para os atletas.
 */
export function SimulationPairsTab({ board, candidates }: { board: CategoryBoard; candidates: SimCandidate[] }) {
  const categoryId = board.category.id;
  const options = candidates.map((c) => ({ value: c.id, label: `${c.name}${c.status ? ` · ${STATUS_LABEL[c.status]}` : ""}` }));
  const groupOptions = board.groups.map((g) => ({ value: g.id, label: `Grupo ${g.name}` }));

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <section className="space-y-4">
        <div className="card space-y-3 p-4">
          <h2 className="font-bold text-white">Nova dupla simulada</h2>
          <p className="text-sm text-sky/70">
            Escolha dois atletas cadastrados no site. Não precisam estar inscritos nem ter pago. {candidates.length} atleta(s) disponível(is).
          </p>
          <ActionForm action={createSimulationPairAction} className="space-y-3">
            <input type="hidden" name="categoryId" value={categoryId} />
            <Field label="Atleta 1">
              <Select name="player1UserId" options={options} placeholder="— escolher —" />
            </Field>
            <Field label="Atleta 2">
              <Select name="player2UserId" options={options} placeholder="— escolher —" />
            </Field>
            <Field label="Nome da dupla (opcional)">
              <input className="input" name="name" placeholder="Ex.: Ana e Bia" maxLength={80} />
            </Field>
            <SubmitButton className="btn btn-primary w-full">Criar dupla</SubmitButton>
          </ActionForm>
        </div>

        <ActionForm action={copyRealPairsAction} className="card space-y-2 p-4">
          <input type="hidden" name="categoryId" value={categoryId} />
          <h2 className="font-bold text-white">Copiar duplas oficiais</h2>
          <p className="text-sm text-sky/70">Traz para cá as duplas já montadas na categoria oficial. Quem já está na simulação é pulado.</p>
          <SubmitButton className="btn btn-ghost w-full">Copiar duplas</SubmitButton>
        </ActionForm>

        <ActionForm action={resetSimulationAction} className="card space-y-2 border-red-400/30 p-4">
          <input type="hidden" name="categoryId" value={categoryId} />
          <h2 className="font-bold text-white">Recomeçar a simulação</h2>
          <p className="text-sm text-sky/70">Apaga duplas, grupos e jogos da simulação. A categoria oficial não muda.</p>
          <SubmitButton className="btn btn-danger w-full" confirm="Apagar tudo desta simulação?">
            Zerar simulação
          </SubmitButton>
        </ActionForm>
      </section>

      <section className="space-y-2">
        <h2 className="font-bold text-white">Duplas da simulação ({board.pairs.length})</h2>
        {board.pairs.length === 0 && <p className="card p-4 text-sm text-sky/60">Nenhuma dupla ainda.</p>}
        {board.pairs.map((pair) => (
          <div key={pair.id} className="card p-3">
            <ActionForm action={updatePairAction} className="grid grid-cols-[1fr_5rem] gap-2 sm:grid-cols-[1fr_5rem_9rem_auto]">
              <input type="hidden" name="pairId" value={pair.id} />
              <input type="hidden" name="finalPositionOverride" value={pair.finalPositionOverride ?? ""} />
              <input type="hidden" name="finalLabelOverride" value={pair.finalLabelOverride ?? ""} />
              <div className="flex items-center gap-2">
                <PairAvatars players={board.players.get(pair.id) ?? []} size="sm" />
                <input className="input py-2" name="name" defaultValue={pair.name} required aria-label="Nome da dupla" />
              </div>
              <input className="input py-2" name="seed" defaultValue={pair.seed ?? ""} placeholder="Seed" aria-label="Seed" />
              <Select name="groupId" defaultValue={pair.groupId} options={groupOptions} placeholder="Sem grupo" className="py-2" />
              <SubmitButton className="btn btn-primary py-2 text-sm">Salvar</SubmitButton>
            </ActionForm>
            <p className="mt-2 text-xs text-sky/70">{(board.players.get(pair.id) ?? []).map((p) => p.name).join(" + ")}</p>
            <ActionForm action={deletePairAction} className="mt-1 text-right">
              <input type="hidden" name="pairId" value={pair.id} />
              <SubmitButton className="text-xs text-red-300/80 underline" confirm={`Remover a dupla ${pair.name} da simulação?`}>
                remover dupla
              </SubmitButton>
            </ActionForm>
          </div>
        ))}
      </section>
    </div>
  );
}

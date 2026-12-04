import { Avatar, PairAvatars } from "@/components/ui/avatar";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { CategoryBoard } from "@/lib/services/board";
import { suggestPairs, type UnpairedRegistration } from "@/lib/services/competition";
import { createPairAction, deletePairAction, updatePairAction } from "@/app/admin/actions";
import { Field, Select } from "../fields";

/** Etapa 1: montar as duplas a partir dos atletas com pagamento confirmado. */
export function PairsAdminTab({ board, unpaired }: { board: CategoryBoard; unpaired: UnpairedRegistration[] }) {
  const suggestions = suggestPairs(unpaired);
  const athleteOptions = unpaired.map((u) => ({ value: u.id, label: u.partnerName ? `${u.name} (quer jogar com ${u.partnerName})` : u.name }));
  const groupOptions = board.groups.map((g) => ({ value: g.id, label: `Grupo ${g.name}` }));

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <section className="space-y-4">
        {suggestions.length > 0 && (
          <div className="card space-y-2 border-ball/40 p-4">
            <h2 className="font-bold text-white">Duplas sugeridas ({suggestions.length})</h2>
            <p className="text-xs text-sky/60">Atletas pagos que indicaram um ao outro (ou um indicou o outro) na inscrição.</p>
            {suggestions.map(([a, b]) => (
              <ActionForm key={a.id} action={createPairAction} className="flex items-center gap-3 rounded-xl bg-abyss/50 p-2">
                <input type="hidden" name="categoryId" value={board.category.id} />
                <input type="hidden" name="player1RegistrationId" value={a.id} />
                <input type="hidden" name="player2RegistrationId" value={b.id} />
                <PairAvatars players={[a, b]} size="sm" />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">
                  {a.name} + {b.name}
                </span>
                <SubmitButton className="btn btn-primary px-3 py-1.5 text-xs">Formar dupla</SubmitButton>
              </ActionForm>
            ))}
          </div>
        )}
        <div className="card space-y-3 p-4">
          <h2 className="font-bold text-white">Nova dupla</h2>
          <p className="text-sm text-sky/70">Escolha dois atletas com pagamento confirmado. O nome é preenchido automaticamente se ficar em branco.</p>
          <ActionForm action={createPairAction} className="space-y-3">
            <input type="hidden" name="categoryId" value={board.category.id} />
            <Field label="Atleta 1">
              <Select name="player1RegistrationId" options={athleteOptions} placeholder="— escolher —" />
            </Field>
            <Field label="Atleta 2">
              <Select name="player2RegistrationId" options={athleteOptions} placeholder="— escolher —" />
            </Field>
            <div className="grid grid-cols-[1fr_6rem] gap-2">
              <Field label="Nome da dupla (opcional)">
                <input className="input" name="name" placeholder="Ex.: Ana e Bia" maxLength={80} />
              </Field>
              <Field label="Seed">
                <input className="input" name="seed" placeholder="A1" maxLength={6} />
              </Field>
            </div>
            <SubmitButton className="btn btn-primary w-full">Criar dupla</SubmitButton>
            <p className="text-xs text-sky/50">Para uma dupla fora do sistema (ex.: convidados), deixe os atletas em branco e preencha só o nome.</p>
          </ActionForm>
        </div>

        <div className="card space-y-2 p-4">
          <h2 className="font-bold text-white">Atletas pagos sem dupla ({unpaired.length})</h2>
          {unpaired.length === 0 && <p className="text-sm text-sky/60">Todos os atletas pagos já estão em duplas.</p>}
          <ul className="divide-y divide-sky/5 text-sm">
            {unpaired.map((u) => (
              <li key={u.id} className="flex items-center gap-2 py-1.5">
                <Avatar player={u} size="xs" />
                <span>
                  <span className="text-white">{u.name}</span>
                  {u.partnerName && (
                    <span className="text-sky/60">
                      {" "}
                      → quer jogar com {u.partnerName}
                      {u.partnerUserId ? " ✓" : " (sem cadastro)"}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-bold text-white">Duplas da categoria ({board.pairs.length})</h2>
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
            <ActionForm action={deletePairAction} className="mt-1 text-right">
              <input type="hidden" name="pairId" value={pair.id} />
              <SubmitButton className="text-xs text-red-300/80 underline" confirm={`Remover a dupla ${pair.name}? Os atletas voltam para a lista de sem dupla.`}>
                remover dupla
              </SubmitButton>
            </ActionForm>
          </div>
        ))}
      </section>
    </div>
  );
}

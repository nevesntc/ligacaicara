import { PlacementsList } from "@/components/tournament/placements-list";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { CategoryBoard } from "@/lib/services/board";
import { updatePairAction } from "@/app/admin/actions";

/** Etapa 5: classificação final calculada, com ajuste manual de posição e texto. */
export function PlacementsAdminTab({ board }: { board: CategoryBoard }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="space-y-2">
        <h2 className="font-bold text-white">Ajustes manuais</h2>
        <p className="text-sm text-sky/70">
          A classificação é calculada pelo mata-mata e pela fase de grupos. Preencha só se precisar forçar uma posição ou trocar o texto (ex.:
          “Desclassificada”). Deixe em branco para voltar ao automático.
        </p>
        {board.placements.map((p) => {
          const pair = board.pairsById.get(p.pair.id)!;
          return (
            <ActionForm key={pair.id} action={updatePairAction} className="card grid grid-cols-[3rem_1fr] items-center gap-2 p-3 sm:grid-cols-[3rem_1fr_5rem_10rem_auto]">
              <input type="hidden" name="pairId" value={pair.id} />
              <input type="hidden" name="name" value={pair.name} />
              <input type="hidden" name="seed" value={pair.seed ?? ""} />
              <input type="hidden" name="groupId" value={pair.groupId ?? ""} />
              <span className="display text-xl text-ball">{p.position}º</span>
              <span className="truncate text-sm font-semibold text-white">{pair.name}</span>
              <input className="input py-1.5 text-sm" type="number" min={1} name="finalPositionOverride" defaultValue={pair.finalPositionOverride ?? ""} placeholder="Pos." aria-label="Posição manual" />
              <input className="input py-1.5 text-sm" name="finalLabelOverride" defaultValue={pair.finalLabelOverride ?? ""} placeholder={p.label} aria-label="Texto manual" />
              <SubmitButton className="btn btn-primary py-1.5 text-sm">Salvar</SubmitButton>
            </ActionForm>
          );
        })}
      </section>
      <section className="space-y-2">
        <h2 className="font-bold text-white">Como aparece no site</h2>
        <PlacementsList board={board} />
      </section>
    </div>
  );
}

import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { CategoryBoard } from "@/lib/services/board";
import { createGroupAction, deleteGroupAction, distributePairsAction, drawGroupStageAction, generateGroupMatchesAction, saveAdjustmentAction } from "@/app/admin/actions";
import { MAX_GROUPS, suggestGroupCount } from "@/lib/domain/draw";

/** Etapa 2: grupos, sorteio de duplas, geração dos jogos e ajustes manuais da tabela. */
export function GroupsAdminTab({ board }: { board: CategoryBoard }) {
  const categoryId = board.category.id;
  const adjustments = new Map(board.adjustments.map((a) => [a.pairId, a]));
  const withoutGroup = board.pairs.filter((p) => !p.groupId).length;
  const hasGroupMatches = board.matches.some((m) => m.phase === "group");
  const pairCount = board.pairs.length;
  const suggested = suggestGroupCount(pairCount);
  const maxGroups = Math.max(1, Math.min(MAX_GROUPS, Math.floor(pairCount / 2)));

  return (
    <div className="space-y-6">
      <ActionForm action={drawGroupStageAction} className="card space-y-3 border-ball/40 p-4">
        <input type="hidden" name="categoryId" value={categoryId} />
        <div>
          <p className="font-bold text-white">Sortear fase de grupos</p>
          <p className="text-sm text-sky/70">
            Sorteia as {pairCount} duplas nos grupos (A, B, C...), numera as seeds e já gera os jogos todos contra todos. Grupos com tamanhos
            diferentes ficam com no máximo 1 dupla de diferença.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="space-y-1">
            <span className="block text-xs font-semibold uppercase tracking-wide text-sky/70">Quantidade de grupos</span>
            <input className="input w-28" type="number" name="groupCount" min={1} max={maxGroups} defaultValue={suggested || 1} required />
          </label>
          <SubmitButton
            className="btn btn-primary"
            disabled={pairCount < 2}
            confirm={board.groups.length || board.matches.length ? "Isso apaga os grupos, os jogos e o mata-mata atuais (e placares) e sorteia de novo. Continuar?" : undefined}
          >
            {board.groups.length ? "Sortear de novo" : "Sortear grupos"}
          </SubmitButton>
        </div>
        <p className="text-xs text-sky/60">
          {pairCount < 2 ? "Monte pelo menos 2 duplas antes." : `Sugestão para ${pairCount} duplas: ${suggested} grupo(s), de 3 a 4 duplas cada.`}
        </p>
      </ActionForm>

      <p className="text-xs font-semibold uppercase tracking-wide text-sky/50">Ou monte à mão</p>
      <div className="grid gap-3 md:grid-cols-3">
        <ActionForm action={createGroupAction} className="card space-y-2 p-4">
          <input type="hidden" name="categoryId" value={categoryId} />
          <p className="font-bold text-white">Criar grupo</p>
          <div className="flex gap-2">
            <input className="input" name="name" placeholder="A" maxLength={4} required />
            <SubmitButton className="btn btn-primary">Criar</SubmitButton>
          </div>
        </ActionForm>
        <ActionForm action={distributePairsAction} className="card space-y-2 p-4">
          <input type="hidden" name="categoryId" value={categoryId} />
          <p className="font-bold text-white">Distribuir duplas</p>
          <p className="text-xs text-sky/60">{withoutGroup} dupla(s) sem grupo. Sorteia cada uma no grupo com menos duplas e renumera as seeds (A1, A2...).</p>
          <SubmitButton className="btn btn-ghost w-full">Distribuir</SubmitButton>
        </ActionForm>
        <ActionForm action={generateGroupMatchesAction} className="card space-y-2 p-4">
          <input type="hidden" name="categoryId" value={categoryId} />
          <p className="font-bold text-white">Gerar jogos dos grupos</p>
          <p className="text-xs text-sky/60">Todos contra todos, intercalando os grupos (J1 grupo A, J2 grupo B...).</p>
          <SubmitButton
            className="btn btn-primary w-full"
            confirm={hasGroupMatches ? "Isso apaga os jogos atuais da fase de grupos (e placares) e cria de novo. Continuar?" : undefined}
          >
            {hasGroupMatches ? "Gerar novamente" : "Gerar jogos"}
          </SubmitButton>
        </ActionForm>
      </div>

      {board.standings.map(({ group, rows }) => (
        <section key={group.id} className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="display text-3xl text-ball">Grupo {group.name}</h2>
            <ActionForm action={deleteGroupAction}>
              <input type="hidden" name="groupId" value={group.id} />
              <SubmitButton className="text-xs text-red-300/80 underline" confirm={`Remover o grupo ${group.name} e os jogos dele?`}>
                remover grupo
              </SubmitButton>
            </ActionForm>
          </div>
          <p className="text-xs text-sky/60">
            Tabela calculada pelos jogos. Use “Ajustar” para corrigir números, fixar posição (desempate manual) ou escrever uma observação.
          </p>
          <div className="space-y-2">
            {rows.map((row) => {
              const adj = adjustments.get(row.pair.id);
              return (
                <details key={row.pair.id} className="card px-3 py-2">
                  <summary className="flex cursor-pointer list-none items-center gap-3 text-sm">
                    <span className="display w-8 text-xl text-ball">{row.position}º</span>
                    <span className="flex-1 font-semibold text-white">
                      {row.pair.name} {adj?.positionOverride && <span className="text-xs text-amber-300">(posição fixada)</span>}
                    </span>
                    <span className="text-sky/70">
                      {row.wins}V {row.losses}D · {row.balance > 0 ? "+" : ""}
                      {row.balance}
                    </span>
                    <span className="text-xs font-bold text-ball">Ajustar</span>
                  </summary>
                  <ActionForm action={saveAdjustmentAction} className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-7">
                    <input type="hidden" name="pairId" value={row.pair.id} />
                    {[
                      ["positionOverride", "Posição", adj?.positionOverride ?? ""],
                      ["winsAdjust", "± Vitórias", adj?.winsAdjust ?? 0],
                      ["lossesAdjust", "± Derrotas", adj?.lossesAdjust ?? 0],
                      ["pointsForAdjust", "± Pts feitos", adj?.pointsForAdjust ?? 0],
                      ["pointsAgainstAdjust", "± Pts sofridos", adj?.pointsAgainstAdjust ?? 0],
                    ].map(([name, label, value]) => (
                      <label key={name} className="space-y-1">
                        <span className="block text-[10px] uppercase text-sky/60">{label}</span>
                        <input className="input py-1.5 text-sm" type="number" name={String(name)} defaultValue={value as string | number} />
                      </label>
                    ))}
                    <label className="col-span-3 space-y-1 sm:col-span-2">
                      <span className="block text-[10px] uppercase text-sky/60">Observação</span>
                      <input className="input py-1.5 text-sm" name="note" defaultValue={adj?.note ?? ""} placeholder="Ex.: W.O. no J5" maxLength={60} />
                    </label>
                    <div className="col-span-3 sm:col-span-7">
                      <SubmitButton className="btn btn-primary w-full py-2 text-sm">Salvar ajuste</SubmitButton>
                    </div>
                  </ActionForm>
                </details>
              );
            })}
            {rows.length === 0 && <p className="card p-3 text-sm text-sky/60">Nenhuma dupla neste grupo.</p>}
          </div>
        </section>
      ))}
    </div>
  );
}

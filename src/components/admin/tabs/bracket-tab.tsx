import { BracketView } from "@/components/tournament/bracket-view";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { CategoryBoard } from "@/lib/services/board";
import { drawKnockoutOnlyAction, fillBracketAction, generateBracketAction, generateKnockoutFromGroupsAction } from "@/app/admin/actions";
import { Select } from "../fields";
import { MatchEditor } from "../match-editor";

/** Etapa 4: estrutura do mata-mata, preenchimento pelos grupos e resultados. */
export function BracketTab({ board }: { board: CategoryBoard }) {
  const knockout = board.matches.filter((m) => m.phase !== "group");
  const suggested = [16, 8, 4, 2].find((n) => n <= board.pairs.length) ?? 2;
  const hasGroups = board.groups.length > 0;
  const smallestGroup = Math.min(...board.standings.map((s) => s.rows.length));
  const perGroupDefault = hasGroups ? Math.max(1, Math.min(2, smallestGroup, Math.floor(16 / board.groups.length))) : 2;
  const confirmReplace = knockout.length ? "Isso apaga o mata-mata atual (e placares). Continuar?" : undefined;

  return (
    <div className="space-y-6">
      <div className="grid gap-3 md:grid-cols-2">
        <ActionForm action={generateKnockoutFromGroupsAction} className="card space-y-3 border-ball/40 p-4">
          <input type="hidden" name="categoryId" value={board.category.id} />
          <p className="font-bold text-white">Mata-mata pelos grupos</p>
          <p className="text-sm text-sky/70">
            Escolha quantos passam de cada grupo. O tamanho da chave é calculado sozinho; se não fechar 2, 4, 8 ou 16, os melhores 1ºs
            colocados ganham BYE. Duplas do mesmo grupo não se cruzam na 1ª rodada.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-sky">
              Classificados por grupo
              <input className="input w-20 py-1.5" type="number" name="perGroup" min={1} max={8} defaultValue={perGroupDefault} required />
            </label>
            <label className="flex items-center gap-2 text-sm text-sky">
              <input type="checkbox" name="thirdPlace" defaultChecked className="h-4 w-4 accent-ball" /> Disputa de 3º lugar
            </label>
          </div>
          <SubmitButton className="btn btn-primary w-full" disabled={!hasGroups} confirm={confirmReplace}>
            {hasGroups ? "Gerar mata-mata" : "Sorteie os grupos antes"}
          </SubmitButton>
        </ActionForm>
        <ActionForm action={drawKnockoutOnlyAction} className="card space-y-3 p-4">
          <input type="hidden" name="categoryId" value={board.category.id} />
          <p className="font-bold text-white">Chave direta sorteada (sem grupos)</p>
          <p className="text-sm text-sky/70">
            Sorteia as {board.pairs.length} duplas direto no mata-mata (até 16). Quem sobra sem adversário ganha BYE e avança. Apaga a fase de
            grupos, se houver.
          </p>
          <label className="flex items-center gap-2 text-sm text-sky">
            <input type="checkbox" name="thirdPlace" defaultChecked className="h-4 w-4 accent-ball" /> Disputa de 3º lugar
          </label>
          <SubmitButton
            className="btn btn-ghost w-full"
            disabled={board.pairs.length < 2}
            confirm={knockout.length || hasGroups ? "Isso apaga grupos, jogos e mata-mata atuais e sorteia a chave. Continuar?" : undefined}
          >
            Sortear chave
          </SubmitButton>
        </ActionForm>
      </div>

      <p className="text-xs font-semibold uppercase tracking-wide text-sky/50">Ou monte à mão</p>
      <div className="grid gap-3 md:grid-cols-2">
        <ActionForm action={generateBracketAction} className="card space-y-3 p-4">
          <input type="hidden" name="categoryId" value={board.category.id} />
          <p className="font-bold text-white">{knockout.length ? "Recriar chaveamento" : "Criar chaveamento"}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Select
              name="size"
              defaultValue={String(suggested)}
              className="w-auto"
              options={[
                { value: "16", label: "Oitavas (16 duplas)" },
                { value: "8", label: "Quartas (8 duplas)" },
                { value: "4", label: "Semifinal (4 duplas)" },
                { value: "2", label: "Só final (2 duplas)" },
              ]}
            />
            <label className="flex items-center gap-2 text-sm text-sky">
              <input type="checkbox" name="thirdPlace" defaultChecked className="h-4 w-4 accent-ball" /> Disputa de 3º lugar
            </label>
          </div>
          <SubmitButton className="btn btn-primary w-full" confirm={knockout.length ? "Isso apaga o mata-mata atual (e placares). Continuar?" : undefined}>
            {knockout.length ? "Recriar" : "Criar"}
          </SubmitButton>
        </ActionForm>
        <ActionForm action={fillBracketAction} className="card space-y-3 p-4">
          <input type="hidden" name="categoryId" value={board.category.id} />
          <p className="font-bold text-white">Preencher com os classificados</p>
          <p className="text-sm text-sky/70">
            Usa a tabela atual dos grupos nas vagas da chave (ex.: 1º A x 2º B) e avança quem tem BYE. Recomeça o mata-mata do zero. Dá para
            trocar qualquer dupla manualmente depois.
          </p>
          <SubmitButton className="btn btn-ghost w-full" disabled={knockout.length === 0} confirm="Recolocar os classificados e zerar os resultados do mata-mata?">
            Preencher
          </SubmitButton>
        </ActionForm>
      </div>

      <BracketView board={board} />

      {knockout.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-bold text-white">Resultados do mata-mata</h2>
          <p className="text-sm text-sky/70">Ao salvar um resultado, o vencedor avança sozinho para o próximo jogo (e o perdedor da semi vai para o 3º lugar).</p>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {knockout.map((m) => (
              <MatchEditor key={m.id} match={m} pairs={board.pairs} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

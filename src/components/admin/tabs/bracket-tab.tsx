import { BracketView } from "@/components/tournament/bracket-view";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { CategoryBoard } from "@/lib/services/board";
import { fillBracketAction, generateBracketAction } from "@/app/admin/actions";
import { Select } from "../fields";
import { MatchEditor } from "../match-editor";

/** Etapa 4: estrutura do mata-mata, preenchimento pelos grupos e resultados. */
export function BracketTab({ board }: { board: CategoryBoard }) {
  const knockout = board.matches.filter((m) => m.phase !== "group");
  const suggested = [16, 8, 4, 2].find((n) => n <= board.pairs.length) ?? 2;

  return (
    <div className="space-y-6">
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
            Usa a tabela atual dos grupos e cruza 1º contra último (ex.: A1 x B4, B2 x A3, B1 x A4, A2 x B3). Dá para trocar qualquer dupla
            manualmente depois.
          </p>
          <SubmitButton className="btn btn-ghost w-full" disabled={knockout.length === 0} confirm="Substituir as duplas da 1ª rodada do mata-mata?">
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

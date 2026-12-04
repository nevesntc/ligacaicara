import { ActionForm } from "@/components/ui/action-form";
import { PillTabs } from "@/components/ui/pill-tabs";
import { SubmitButton } from "@/components/ui/submit-button";
import type { CategoryBoard } from "@/lib/services/board";
import { withParams } from "@/lib/url";
import { createMatchAction } from "@/app/admin/actions";
import { Select } from "../fields";
import { MatchEditor } from "../match-editor";

/** Etapa 3: lançar placares e vencedores de todos os jogos, com filtros. */
export function GamesAdminTab({ board, path, filters }: { board: CategoryBoard; path: string; filters: Record<string, string | undefined> }) {
  const groupName = new Map(board.groups.map((g) => [g.id, g.name]));
  const visible = board.matches.filter((m) => {
    if (filters.fase === "grupos" && m.phase !== "group") return false;
    if (filters.fase === "mata-mata" && m.phase === "group") return false;
    if (filters.fase === "pendentes" && m.status === "finished") return false;
    if (filters.grupo && (m.phase !== "group" || groupName.get(m.groupId ?? "") !== filters.grupo)) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      <PillTabs
        size="sm"
        label="Filtrar jogos"
        items={[
          { href: withParams(path, filters, { fase: undefined, grupo: undefined }), label: "Todos", active: !filters.fase && !filters.grupo },
          { href: withParams(path, filters, { fase: "pendentes", grupo: undefined }), label: "Sem resultado", active: filters.fase === "pendentes" },
          { href: withParams(path, filters, { fase: "mata-mata", grupo: undefined }), label: "Mata-mata", active: filters.fase === "mata-mata" },
          ...board.groups.map((g) => ({
            href: withParams(path, filters, { fase: undefined, grupo: g.name }),
            label: `Grupo ${g.name}`,
            active: filters.grupo === g.name,
          })),
        ]}
      />
      {visible.length === 0 && <p className="card p-4 text-sm text-sky/60">Nenhum jogo aqui. Gere os jogos na etapa Grupos ou Mata-mata.</p>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((m) => (
          <MatchEditor key={m.id} match={m} pairs={board.pairs} groupName={groupName.get(m.groupId ?? "")} />
        ))}
      </div>
      <ActionForm action={createMatchAction} className="card flex flex-wrap items-end gap-2 p-4">
        <input type="hidden" name="categoryId" value={board.category.id} />
        <p className="w-full font-bold text-white">Adicionar jogo avulso</p>
        <Select
          name="phase"
          className="w-auto"
          options={[
            { value: "group", label: "Fase de grupos" },
            { value: "round_of_16", label: "Oitavas" },
            { value: "quarterfinal", label: "Quartas" },
            { value: "semifinal", label: "Semifinal" },
            { value: "third_place", label: "3º lugar" },
            { value: "final", label: "Final" },
          ]}
        />
        <Select name="groupId" className="w-auto" options={board.groups.map((g) => ({ value: g.id, label: `Grupo ${g.name}` }))} placeholder="Grupo (se fase de grupos)" />
        <SubmitButton className="btn btn-ghost">Adicionar</SubmitButton>
      </ActionForm>
    </div>
  );
}

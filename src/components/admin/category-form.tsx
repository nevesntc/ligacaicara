import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { Category } from "@/lib/db/schema";
import { createCategoryAction, updateCategoryAction } from "@/app/admin/actions";
import { Field, Select } from "./fields";

/** Formulário de criação/edição de categoria. */
export function CategoryForm({ category, tournamentId }: { category?: Category; tournamentId: string }) {
  return (
    <ActionForm action={category ? updateCategoryAction : createCategoryAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {category ? <input type="hidden" name="id" value={category.id} /> : <input type="hidden" name="tournamentId" value={tournamentId} />}
      <Field label="Nome" className="sm:col-span-2">
        <input className="input" name="name" defaultValue={category?.name} required />
      </Field>
      <Field label="Dia">
        <input className="input" type="date" name="day" defaultValue={category?.day} required />
      </Field>
      <Field label="Horário">
        <input className="input" type="time" name="startTime" defaultValue={category?.startTime ?? "08:00"} required />
      </Field>
      <Field label="Valor por atleta (R$)">
        <input className="input" name="price" inputMode="decimal" defaultValue={category ? (category.priceCents / 100).toFixed(2).replace(".", ",") : ""} placeholder="120,00" required />
      </Field>
      <Field label="Pontos por jogo">
        <input className="input" type="number" name="pointsToWin" min={1} max={50} defaultValue={category?.pointsToWin ?? 18} />
      </Field>
      <Field label="Limite de duplas">
        <input className="input" type="number" name="maxPairs" min={2} defaultValue={category?.maxPairs ?? ""} placeholder="Sem limite" />
      </Field>
      <Field label="Ordem">
        <input className="input" type="number" name="sortOrder" min={0} defaultValue={category?.sortOrder ?? 0} />
      </Field>
      <Field label="Situação">
        <Select
          name="status"
          defaultValue={category?.status ?? "upcoming"}
          options={[
            { value: "upcoming", label: "Em breve (inscrições)" },
            { value: "in_progress", label: "Em andamento" },
            { value: "finished", label: "Finalizada" },
          ]}
        />
      </Field>
      <label className="flex items-center gap-2 self-end pb-3 text-sm text-sky">
        <input type="checkbox" name="registrationOpen" defaultChecked={category?.registrationOpen ?? true} className="h-4 w-4 accent-ball" />
        Inscrições abertas
      </label>
      <div className="flex items-end sm:col-span-2 lg:col-span-2">
        <SubmitButton className="btn btn-primary w-full">{category ? "Salvar categoria" : "Criar categoria"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { Tournament } from "@/lib/db/schema";
import { createTournamentAction, saveTournamentAction } from "@/app/admin/actions";
import { Field } from "./fields";

/** Formulário de criação/edição de evento. */
export function TournamentForm({ tournament }: { tournament?: Tournament }) {
  return (
    <ActionForm action={tournament ? saveTournamentAction : createTournamentAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {tournament && <input type="hidden" name="id" value={tournament.id} />}
      <Field label="Nome do evento" className="sm:col-span-2">
        <input className="input" name="name" defaultValue={tournament?.name} placeholder="Liga Caiçara FTV 2028" required minLength={3} maxLength={80} />
      </Field>
      <Field label="Local">
        <input className="input" name="location" defaultValue={tournament?.location} placeholder="Praia do Arrastão" required />
      </Field>
      <Field label="Cidade">
        <input className="input" name="city" defaultValue={tournament?.city} placeholder="São Sebastião - SP" required />
      </Field>
      <Field label="Início">
        <input className="input" type="date" name="startsOn" defaultValue={tournament?.startsOn} required />
      </Field>
      <Field label="Fim">
        <input className="input" type="date" name="endsOn" defaultValue={tournament?.endsOn} required />
      </Field>
      <Field label="Descrição" className="sm:col-span-2">
        <input className="input" name="description" defaultValue={tournament?.description ?? ""} maxLength={500} />
      </Field>
      <div className="sm:col-span-2 lg:col-span-4">
        <SubmitButton>{tournament ? "Salvar evento" : "Criar evento"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

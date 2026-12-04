import type { Metadata } from "next";
import Link from "next/link";
import { CategoryForm } from "@/components/admin/category-form";
import { Field } from "@/components/admin/fields";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { getTournament, listCategories } from "@/lib/services/catalog";
import { saveTournamentAction } from "../actions";

export const metadata: Metadata = { title: "Evento e categorias" };

export default async function AdminEventPage() {
  const [tournament, categories] = await Promise.all([getTournament(), listCategories()]);
  if (!tournament) {
    return <p className="card p-6">Nenhum evento cadastrado. Rode <code>npm run db:seed</code> para criar o evento inicial.</p>;
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="display text-4xl text-white">Evento</h1>
        <ActionForm action={saveTournamentAction} className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <input type="hidden" name="id" value={tournament.id} />
          <Field label="Nome" className="sm:col-span-2">
            <input className="input" name="name" defaultValue={tournament.name} required />
          </Field>
          <Field label="Local">
            <input className="input" name="location" defaultValue={tournament.location} required />
          </Field>
          <Field label="Cidade">
            <input className="input" name="city" defaultValue={tournament.city} required />
          </Field>
          <Field label="Início">
            <input className="input" type="date" name="startsOn" defaultValue={tournament.startsOn} required />
          </Field>
          <Field label="Fim">
            <input className="input" type="date" name="endsOn" defaultValue={tournament.endsOn} required />
          </Field>
          <Field label="Descrição" className="sm:col-span-2">
            <input className="input" name="description" defaultValue={tournament.description ?? ""} />
          </Field>
          <div className="sm:col-span-2 lg:col-span-4">
            <SubmitButton>Salvar evento</SubmitButton>
          </div>
        </ActionForm>
      </section>

      <section className="space-y-3">
        <h2 className="display text-3xl text-white">Categorias</h2>
        {categories.map((c) => (
          <details key={c.id} className="card group p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
              <span className="font-bold text-white">{c.name}</span>
              <span className="flex items-center gap-2">
                <Link href={`/admin/categorias/${c.id}`} className="btn btn-primary px-3 py-1.5 text-xs">
                  Gerenciar jogos
                </Link>
                <span className="text-sky/60 transition group-open:rotate-90">›</span>
              </span>
            </summary>
            <div className="mt-4">
              <CategoryForm category={c} tournamentId={tournament.id} />
            </div>
          </details>
        ))}
        <details className="card p-4">
          <summary className="cursor-pointer font-bold text-ball">+ Nova categoria</summary>
          <div className="mt-4">
            <CategoryForm tournamentId={tournament.id} />
          </div>
        </details>
      </section>
    </div>
  );
}

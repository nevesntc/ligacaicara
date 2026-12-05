import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CategoryForm } from "@/components/admin/category-form";
import { Field } from "@/components/admin/fields";
import { TournamentForm } from "@/components/admin/tournament-form";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { getTournamentById, listCategories } from "@/lib/services/catalog";
import { uuidSchema } from "@/lib/validation";
import { deleteTournamentAction, setTournamentArchivedAction } from "../../actions";

export const metadata: Metadata = { title: "Evento e categorias" };

export default async function AdminEventPage({ params }: PageProps<"/admin/eventos/[id]">) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const [tournament, categories] = await Promise.all([getTournamentById(id), listCategories(id)]);
  if (!tournament) notFound();

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <Link href="/admin/eventos" className="text-sm text-sky/70 hover:text-white">
          ← Eventos
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="display text-4xl text-white">{tournament.name}</h1>
          {tournament.archived ? (
            <span className="rounded-full bg-sky/10 px-2 py-0.5 text-xs font-bold text-sky/80">Arquivado</span>
          ) : (
            <Link href={`/evento/${tournament.slug}`} className="text-sm text-sky/70 hover:text-white">
              Ver no site ↗
            </Link>
          )}
        </div>
        <div className="card p-4">
          <TournamentForm tournament={tournament} />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="display text-3xl text-white">Categorias</h2>
        {categories.length === 0 && <p className="text-sky/70">Nenhuma categoria ainda.</p>}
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

      <section className="space-y-3">
        <h2 className="display text-2xl text-white">Arquivar ou excluir</h2>
        <div className="card space-y-3 p-4">
          <p className="text-sm text-sky/70">
            {tournament.archived
              ? "Reativar faz o evento voltar ao site e às inscrições."
              : "Arquivar tira o evento do site e das inscrições, mas guarda tudo (resultados e pagamentos)."}
          </p>
          <ActionForm action={setTournamentArchivedAction}>
            <input type="hidden" name="id" value={tournament.id} />
            <input type="hidden" name="archived" value={tournament.archived ? "false" : "true"} />
            <SubmitButton className="btn btn-ghost" confirm={tournament.archived ? undefined : `Arquivar "${tournament.name}"?`}>
              {tournament.archived ? "Reativar evento" : "Arquivar evento"}
            </SubmitButton>
          </ActionForm>
        </div>
        <div className="card space-y-3 border-red-400/30 p-4">
          <p className="text-sm text-sky/70">
            Excluir apaga o evento com todas as categorias, inscrições, duplas e jogos, sem volta. Não é possível excluir se houver
            inscrição paga: nesse caso, arquive.
          </p>
          <ActionForm action={deleteTournamentAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <input type="hidden" name="id" value={tournament.id} />
            <Field label={`Digite "${tournament.name}" para confirmar`} className="flex-1">
              <input className="input" name="confirmName" autoComplete="off" required />
            </Field>
            <SubmitButton className="btn btn-danger" pendingText="Excluindo...">
              Excluir evento
            </SubmitButton>
          </ActionForm>
        </div>
      </section>
    </div>
  );
}

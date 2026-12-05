import type { Metadata } from "next";
import { ActionForm } from "@/components/ui/action-form";
import { Avatar } from "@/components/ui/avatar";
import { SubmitButton } from "@/components/ui/submit-button";
import { photoUrl } from "@/lib/domain/image";
import { formatDateTime } from "@/lib/format";
import { listAthletesForAdmin } from "@/lib/services/accounts";
import { firstParam } from "@/lib/url";
import { removeAthleteAction } from "../actions";

export const metadata: Metadata = { title: "Atletas" };

const LIMIT = 100;

export default async function AdminAthletesPage({ searchParams }: PageProps<"/admin/atletas">) {
  const busca = (firstParam((await searchParams).busca) ?? "").slice(0, 60);
  const athletes = await listAthletesForAdmin(busca, LIMIT);

  return (
    <div className="space-y-5">
      <h1 className="display text-4xl text-white">Atletas</h1>
      <form className="flex gap-2" role="search">
        <input className="input flex-1" name="busca" defaultValue={busca} placeholder="Buscar por nome ou e-mail" aria-label="Buscar atleta" />
        <button className="btn btn-primary">Buscar</button>
      </form>
      <p className="text-sm text-sky/70">
        {athletes.length === LIMIT ? `Mostrando os primeiros ${LIMIT}. Use a busca para achar alguém.` : `${athletes.length} atleta(s)`}
      </p>

      <ul className="space-y-2">
        {athletes.map((a) => (
          <li key={a.id} className="card flex flex-col gap-3 p-4 md:flex-row md:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Avatar player={{ name: a.name, photoUrl: photoUrl(a.id, a.photoUpdatedAt) }} size="md" />
              <div className="min-w-0 space-y-0.5">
                <p className="truncate font-bold text-white">{a.name}</p>
                <p className="truncate text-sm text-sky/70">
                  {a.email} {a.phone && `· ${a.phone}`}
                </p>
                <p className="text-xs text-sky/50">
                  Cadastro em {formatDateTime(a.createdAt)} · {a.registrationCount} inscrição(ões), {a.paidCount} paga(s)
                </p>
              </div>
            </div>
            <ActionForm action={removeAthleteAction}>
              <input type="hidden" name="userId" value={a.id} />
              <SubmitButton
                className="btn btn-danger text-xs"
                pendingText="Removendo..."
                confirm={
                  a.paidCount > 0
                    ? `Remover ${a.name}? A conta é desativada, os dados pessoais apagados e o atleta sai das duplas. Os pagamentos ficam registrados de forma anônima (estorno, se houver, é no Mercado Pago).`
                    : `Remover ${a.name}? A conta e as inscrições são apagadas e o atleta sai das duplas. Não tem volta.`
                }
              >
                Remover atleta
              </SubmitButton>
            </ActionForm>
          </li>
        ))}
      </ul>
    </div>
  );
}

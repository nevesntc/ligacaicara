import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CategoryForm } from "@/components/admin/category-form";
import { BracketTab } from "@/components/admin/tabs/bracket-tab";
import { GamesAdminTab } from "@/components/admin/tabs/games-tab";
import { GroupsAdminTab } from "@/components/admin/tabs/groups-tab";
import { PairsAdminTab } from "@/components/admin/tabs/pairs-tab";
import { PlacementsAdminTab } from "@/components/admin/tabs/placements-tab";
import { SimulationPairsTab } from "@/components/admin/tabs/simulation-pairs-tab";
import { ActionForm } from "@/components/ui/action-form";
import { PillTabs } from "@/components/ui/pill-tabs";
import { CategoryStatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { loadCategoryBoard } from "@/lib/services/board";
import { listActiveAthletes } from "@/lib/services/accounts";
import { getCategoryById } from "@/lib/services/catalog";
import { listUnpairedRegistrations } from "@/lib/services/competition";
import { getSimulationOf, listSimulationCandidates } from "@/lib/services/simulation";
import { firstParam, withParams } from "@/lib/url";
import { uuidSchema } from "@/lib/validation";
import { deleteCategoryAction, openSimulationAction } from "../../actions";

export const metadata: Metadata = { title: "Categoria" };

const TABS = [
  { key: "duplas", label: "1. Duplas" },
  { key: "grupos", label: "2. Grupos" },
  { key: "jogos", label: "3. Jogos" },
  { key: "chave", label: "4. Mata-mata" },
  { key: "classificacao", label: "5. Classificação" },
  { key: "config", label: "Configurações" },
] as const;

export default async function AdminCategoryPage({ params, searchParams }: PageProps<"/admin/categorias/[id]">) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const sp = await searchParams;
  const board = await loadCategoryBoard(id);
  if (!board) notFound();

  // Simulação interna: mesma tela e mesmas regras, mas com duplas de qualquer atleta cadastrado e sem página pública.
  const realId = board.category.simulationOfId;
  const isSimulation = !!realId;
  const tabs = isSimulation ? TABS.filter((t) => t.key !== "config") : TABS;
  const tab = tabs.find((t) => t.key === firstParam(sp.aba))?.key ?? "duplas";
  const path = `/admin/categorias/${id}`;
  const filters = { aba: tab, fase: firstParam(sp.fase), grupo: firstParam(sp.grupo) };
  const [real, simulation] = await Promise.all([
    realId ? getCategoryById(realId) : null,
    isSimulation ? null : getSimulationOf(id),
  ]);

  return (
    <div className="space-y-5">
      {isSimulation && (
        <div className="rounded-xl border-2 border-dashed border-amber-300/60 bg-amber-300/10 p-3 text-sm text-amber-100" role="status">
          <b className="text-amber-300">SIMULAÇÃO</b> · Só o admin vê esta tela. Nada daqui aparece no site, nas inscrições ou nos pagamentos.
          Use para testar o sorteio, a tabela e o mata-mata com qualquer atleta cadastrado.
        </div>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href={real ? `/admin/categorias/${real.id}` : "/admin"} className="text-sm text-sky/70 hover:text-white">
            {real ? "← Categoria oficial" : "← Resumo"}
          </Link>
          <h1 className="display text-4xl text-white">
            {board.category.name}
            {isSimulation && <span className="text-amber-300"> · Simulação</span>}
          </h1>
          <p className="flex items-center gap-2 text-sm text-sky/70">
            {!isSimulation && <CategoryStatusBadge status={board.category.status} />} {board.pairs.length} duplas · {board.groups.length} grupos ·{" "}
            {board.matches.length} jogos
          </p>
        </div>
        {!isSimulation && (
          <div className="flex flex-wrap gap-2">
            <ActionForm action={openSimulationAction}>
              <input type="hidden" name="categoryId" value={id} />
              <SubmitButton className="btn btn-ghost border-amber-300/50 text-sm text-amber-200">
                {simulation ? "Abrir simulação" : "Criar simulação"}
              </SubmitButton>
            </ActionForm>
            <Link href={`/categoria/${board.category.slug}`} className="btn btn-ghost text-sm" target="_blank">
              Ver página pública ↗
            </Link>
          </div>
        )}
      </div>

      <PillTabs label="Etapas da categoria" items={tabs.map((t) => ({ href: withParams(path, {}, { aba: t.key }), label: t.label, active: t.key === tab }))} />

      {tab === "duplas" &&
        (isSimulation ? (
          <SimulationPairsTab board={board} candidates={await listSimulationCandidates(id)} />
        ) : (
          <PairsAdminTab board={board} unpaired={await listUnpairedRegistrations(id)} athletes={await listActiveAthletes()} />
        ))}
      {tab === "grupos" && <GroupsAdminTab board={board} />}
      {tab === "jogos" && <GamesAdminTab board={board} path={path} filters={filters} />}
      {tab === "chave" && <BracketTab board={board} />}
      {tab === "classificacao" && <PlacementsAdminTab board={board} />}
      {tab === "config" && (
        <div className="space-y-6">
          <div className="card p-4">
            <CategoryForm category={board.category} tournamentId={board.category.tournamentId} />
          </div>
          <ActionForm action={deleteCategoryAction} className="card space-y-2 border-red-400/30 p-4">
            <input type="hidden" name="id" value={board.category.id} />
            <p className="text-sm text-sky/70">Excluir a categoria apaga duplas, grupos, jogos e inscrições dela.</p>
            <SubmitButton className="btn btn-danger" confirm="Excluir esta categoria e tudo dentro dela? Não dá para desfazer.">
              Excluir categoria
            </SubmitButton>
          </ActionForm>
        </div>
      )}
    </div>
  );
}

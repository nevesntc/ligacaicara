import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CategoryForm } from "@/components/admin/category-form";
import { BracketTab } from "@/components/admin/tabs/bracket-tab";
import { GamesAdminTab } from "@/components/admin/tabs/games-tab";
import { GroupsAdminTab } from "@/components/admin/tabs/groups-tab";
import { PairsAdminTab } from "@/components/admin/tabs/pairs-tab";
import { PlacementsAdminTab } from "@/components/admin/tabs/placements-tab";
import { ActionForm } from "@/components/ui/action-form";
import { PillTabs } from "@/components/ui/pill-tabs";
import { CategoryStatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { loadCategoryBoard } from "@/lib/services/board";
import { listUnpairedPaidRegistrations } from "@/lib/services/competition";
import { firstParam, withParams } from "@/lib/url";
import { uuidSchema } from "@/lib/validation";
import { deleteCategoryAction } from "../../actions";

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

  const tab = TABS.find((t) => t.key === firstParam(sp.aba))?.key ?? "duplas";
  const path = `/admin/categorias/${id}`;
  const filters = { aba: tab, fase: firstParam(sp.fase), grupo: firstParam(sp.grupo) };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/admin" className="text-sm text-sky/70 hover:text-white">
            ← Resumo
          </Link>
          <h1 className="display text-4xl text-white">{board.category.name}</h1>
          <p className="flex items-center gap-2 text-sm text-sky/70">
            <CategoryStatusBadge status={board.category.status} /> {board.pairs.length} duplas · {board.groups.length} grupos · {board.matches.length} jogos
          </p>
        </div>
        <Link href={`/categoria/${board.category.slug}`} className="btn btn-ghost text-sm" target="_blank">
          Ver página pública ↗
        </Link>
      </div>

      <PillTabs label="Etapas da categoria" items={TABS.map((t) => ({ href: withParams(path, {}, { aba: t.key }), label: t.label, active: t.key === tab }))} />

      {tab === "duplas" && <PairsAdminTab board={board} unpaired={await listUnpairedPaidRegistrations(id)} />}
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

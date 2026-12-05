"use client";

import type { ReactNode } from "react";
import { PillButtons } from "@/components/ui/pill-buttons";
import { useCategoryFilters } from "./category-view";

export interface GroupSection {
  name: string;
  node: ReactNode;
}

/** Filtro por grupo da aba "Grupos" (tudo já veio do servidor; aqui só escolhe o que mostrar). */
export function GroupFilter({ sections }: { sections: GroupSection[] }) {
  const { filters, update } = useCategoryFilters();
  const grupo = sections.some((s) => s.name === filters.grupo)
    ? filters.grupo
    : undefined;
  const visible = sections.filter((s) => !grupo || s.name === grupo);

  return (
    <div className="space-y-6">
      {sections.length > 1 && (
        <PillButtons
          size="sm"
          label="Filtrar por grupo"
          items={[
            { key: "", label: "Todos", active: !grupo },
            ...sections.map((s) => ({
              key: s.name,
              label: `Grupo ${s.name}`,
              active: grupo === s.name,
            })),
          ]}
          onSelect={(key) => update({ grupo: key || undefined })}
        />
      )}
      {visible.map((s) => (
        <div key={s.name}>{s.node}</div>
      ))}
    </div>
  );
}

export interface GameItem {
  id: string;
  /** "group" ou fase do mata-mata. */
  phase: string;
  group?: string;
  status: string;
  section: string;
  node: ReactNode;
}

const STATUS_FILTERS = [
  { key: "", label: "Todos" },
  { key: "ao-vivo", label: "Ao vivo" },
  { key: "proximos", label: "Próximos" },
  { key: "finalizados", label: "Finalizados" },
] as const;

const STATUS_OF: Record<string, string> = {
  live: "ao-vivo",
  scheduled: "proximos",
  finished: "finalizados",
};

/** Aba "Jogos": filtros por fase, grupo e situação aplicados no navegador. */
export function GamesFilter({
  games,
  groups,
}: {
  games: GameItem[];
  groups: string[];
}) {
  const { filters, update } = useCategoryFilters();
  const fase =
    filters.fase === "grupos" || filters.fase === "mata-mata"
      ? filters.fase
      : undefined;
  const grupo =
    fase === "grupos" && groups.includes(filters.grupo ?? "")
      ? filters.grupo
      : undefined;
  const status = STATUS_FILTERS.some((s) => s.key && s.key === filters.status)
    ? filters.status
    : undefined;

  const visible = games.filter((g) => {
    if (fase === "grupos" && g.phase !== "group") return false;
    if (fase === "mata-mata" && g.phase === "group") return false;
    if (grupo && g.group !== grupo) return false;
    return !status || STATUS_OF[g.status] === status;
  });

  const sections = new Map<string, GameItem[]>();
  for (const g of visible)
    sections.set(g.section, [...(sections.get(g.section) ?? []), g]);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <PillButtons
          size="sm"
          label="Filtrar por fase"
          items={[
            { key: "", label: "Todas as fases", active: !fase },
            {
              key: "grupos",
              label: "Fase de grupos",
              active: fase === "grupos",
            },
            {
              key: "mata-mata",
              label: "Mata-mata",
              active: fase === "mata-mata",
            },
          ]}
          onSelect={(key) =>
            update({
              fase: key || undefined,
              ...(key !== "grupos" ? { grupo: undefined } : {}),
            })
          }
        />
        {fase === "grupos" && groups.length > 1 && (
          <PillButtons
            size="sm"
            label="Filtrar por grupo"
            items={[
              { key: "", label: "Todos os grupos", active: !grupo },
              ...groups.map((name) => ({
                key: name,
                label: `Grupo ${name}`,
                active: grupo === name,
              })),
            ]}
            onSelect={(key) => update({ grupo: key || undefined })}
          />
        )}
        <PillButtons
          size="sm"
          label="Filtrar por situação"
          items={STATUS_FILTERS.map((s) => ({
            key: s.key,
            label: s.label,
            active: (status ?? "") === s.key,
          }))}
          onSelect={(key) => update({ status: key || undefined })}
        />
      </div>

      {visible.length === 0 && (
        <p className="card p-6 text-center text-sky/70">
          Nenhum jogo encontrado com esses filtros.
        </p>
      )}

      {[...sections.entries()].map(([title, list]) => (
        <section key={title} className="space-y-2">
          <h3 className="display border-b border-sky/10 pb-1 text-lg text-ball">
            {title}
          </h3>
          <div className="grid gap-2 md:grid-cols-2">
            {list.map((g) => (
              <div key={g.id}>{g.node}</div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

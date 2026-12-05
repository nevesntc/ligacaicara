"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { PillButtons } from "@/components/ui/pill-buttons";
import { CATEGORY_TABS, type CategoryTab } from "./category-tabs";

export interface CategoryFilters {
  aba: CategoryTab;
  grupo?: string;
  fase?: string;
  status?: string;
}

interface FiltersContext {
  filters: CategoryFilters;
  update: (patch: Partial<CategoryFilters>) => void;
}

const Ctx = createContext<FiltersContext | null>(null);

export function useCategoryFilters(): FiltersContext {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useCategoryFilters fora de <CategoryView>");
  return ctx;
}

/** Reflete abas e filtros na URL (link compartilhável) sem pedir nada ao servidor. */
function syncUrl(filters: CategoryFilters) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters))
    if (value) params.set(key, value);
  const query = params.toString();
  window.history.replaceState(
    window.history.state,
    "",
    query ? `${window.location.pathname}?${query}` : window.location.pathname,
  );
}

/**
 * A página chega com todas as abas já carregadas. Trocar de aba ou filtro só muda
 * o que aparece na tela; para buscar resultados novos, basta recarregar a página.
 */
export function CategoryView({
  initial,
  panels,
  podium,
}: {
  initial: CategoryFilters;
  panels: Record<CategoryTab, ReactNode>;
  podium: ReactNode;
}) {
  const [filters, setFilters] = useState<CategoryFilters>(initial);
  const update = useCallback((patch: Partial<CategoryFilters>) => {
    setFilters((current) => {
      const next = { ...current, ...patch };
      syncUrl(next);
      return next;
    });
  }, []);
  const value = useMemo(() => ({ filters, update }), [filters, update]);

  return (
    <Ctx.Provider value={value}>
      {filters.aba !== "classificacao" && podium}
      <PillButtons
        variant="tabs"
        label="Seções da categoria"
        items={CATEGORY_TABS.map((t) => ({
          key: t.key,
          label: t.label,
          active: t.key === filters.aba,
        }))}
        onSelect={(aba) => update({ aba })}
      />
      <div
        role="tabpanel"
        aria-label={CATEGORY_TABS.find((t) => t.key === filters.aba)?.label}
      >
        {panels[filters.aba]}
      </div>
    </Ctx.Provider>
  );
}

/** Abas da página da categoria (compartilhado entre servidor e navegador). */
export const CATEGORY_TABS = [
  { key: "grupos", label: "Grupos" },
  { key: "chave", label: "Chave" },
  { key: "jogos", label: "Jogos" },
  { key: "duplas", label: "Duplas" },
  { key: "classificacao", label: "Classificação" },
] as const;
export type CategoryTab = (typeof CATEGORY_TABS)[number]["key"];

export const isCategoryTab = (
  value: string | undefined,
): value is CategoryTab => CATEGORY_TABS.some((t) => t.key === value);

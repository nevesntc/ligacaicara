"use client";

export interface PillButton<K extends string> {
  key: K;
  label: string;
  active: boolean;
}

const ACTIVE =
  "border-ball bg-ball text-navy-950 shadow-[0_0_24px_-6px_rgba(247,233,27,0.7)]";
const IDLE =
  "border-sky/15 bg-navy-950/60 text-sky/90 hover:border-sky/40 hover:text-white";

/**
 * Pílulas que trocam estado no navegador, sem ir ao servidor.
 * `variant="tabs"` vira uma barra de abas (rola na horizontal no celular);
 * `variant="filter"` é um grupo de filtros com aria-pressed.
 */
export function PillButtons<K extends string>({
  items,
  onSelect,
  label,
  size = "md",
  variant = "filter",
}: {
  items: PillButton<K>[];
  onSelect: (key: K) => void;
  label: string;
  size?: "md" | "sm";
  variant?: "tabs" | "filter";
}) {
  const sizing =
    size === "md" ? "px-4 py-2 text-[15px]" : "px-3 py-1.5 text-sm";
  const tabs = variant === "tabs";
  return (
    <div
      role={tabs ? "tablist" : "group"}
      aria-label={label}
      className={
        tabs
          ? "-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
          : "flex flex-wrap gap-2"
      }
    >
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          role={tabs ? "tab" : undefined}
          aria-selected={tabs ? item.active : undefined}
          aria-pressed={tabs ? undefined : item.active}
          onClick={(e) => {
            onSelect(item.key);
            // No celular a barra de abas rola na horizontal: mantém a aba escolhida à vista.
            if (tabs)
              e.currentTarget.scrollIntoView({
                block: "nearest",
                inline: "nearest",
                behavior: "smooth",
              });
          }}
          className={`shrink-0 cursor-pointer whitespace-nowrap rounded-full border font-bold transition ${sizing} ${item.active ? ACTIVE : IDLE}`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

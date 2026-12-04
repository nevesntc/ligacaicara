import Link from "next/link";

export interface PillTab {
  href: string;
  label: string;
  active: boolean;
}

/** Abas/filtros em formato de "pílula", baseados em links (funcionam sem JavaScript). */
export function PillTabs({ items, size = "md", label }: { items: PillTab[]; size?: "md" | "sm"; label: string }) {
  const sizing = size === "md" ? "px-4 py-2 text-[15px]" : "px-3 py-1.5 text-sm";
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-2">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              scroll={false}
              aria-current={item.active ? "page" : undefined}
              className={`block whitespace-nowrap rounded-full border font-bold transition ${sizing} ${
                item.active
                  ? "border-ball bg-ball text-navy-950 shadow-[0_0_24px_-6px_rgba(247,233,27,0.7)]"
                  : "border-sky/15 bg-navy-950/60 text-sky/90 hover:border-sky/40 hover:text-white"
              }`}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

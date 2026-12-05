"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/admin", label: "Resumo", exact: true },
  { href: "/admin/inscricoes", label: "Inscritos" },
  { href: "/admin/eventos", label: "Eventos" },
  { href: "/admin/atletas", label: "Atletas" },
];

/** Abas do painel com a aba atual destacada. Categorias contam como "Eventos". */
export function AdminNav() {
  const pathname = usePathname();
  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname.startsWith(href) || (href === "/admin/eventos" && pathname.startsWith("/admin/categorias"));
  return (
    <nav aria-label="Painel" className="order-last -mx-1 flex w-full gap-1 overflow-x-auto px-1 pb-1 scrollbar-none sm:order-none sm:w-auto sm:flex-1 sm:pb-0">
      {NAV.map((item) => {
        const active = isActive(item.href, item.exact);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition ${
              active ? "bg-ball text-navy-950" : "text-sky/80 hover:bg-navy-800 hover:text-white"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
      <Link href="/" className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold text-sky/60 hover:text-white">
        Ver site ↗
      </Link>
    </nav>
  );
}

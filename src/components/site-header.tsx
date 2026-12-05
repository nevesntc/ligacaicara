import Image from "next/image";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth/session";

export async function SiteHeader() {
  const user = await getSessionUser();
  return (
    <header className="sticky top-0 z-30 border-b border-sky/10 bg-abyss/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Liga Caiçara — início">
          <Image src="/logo-96.webp" alt="" width={44} height={44} priority className="h-11 w-11" />
          <span className="leading-none">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.3em] text-sky/80">Liga</span>
            <span className="display block text-2xl text-ball">Caiçara</span>
            <span className="block text-[9px] font-semibold uppercase tracking-[0.45em] text-sky/60">FTV</span>
          </span>
        </Link>
        <nav className="flex items-center gap-2">
          {user?.role === "admin" && (
            <Link href="/admin" className="btn btn-ghost px-3 py-2 text-sm">
              Painel
            </Link>
          )}
          {user ? (
            <Link href="/minha-conta" className="btn btn-primary px-3 py-2 text-sm">
              Minha conta
            </Link>
          ) : (
            <Link href="/entrar" className="btn btn-primary px-3 py-2 text-sm">
              Entrar
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-sky/10 py-8 text-center text-sm text-sky/60">
      <p>Liga Caiçara FTV · Praia do Arrastão · São Sebastião - SP</p>
      <p className="mt-2 flex justify-center gap-4">
        <Link href="/privacidade" className="underline-offset-4 hover:underline">
          Política de privacidade
        </Link>
        <Link href="/admin" className="underline-offset-4 hover:underline">
          Área do organizador
        </Link>
      </p>
    </footer>
  );
}

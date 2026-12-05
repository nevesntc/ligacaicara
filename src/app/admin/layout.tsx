import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";
import { requireAdmin } from "@/lib/auth/guards";
import { signOutAction } from "../(site)/auth-actions";

export const metadata: Metadata = { title: { default: "Painel", template: "%s · Painel Liga Caiçara" }, robots: { index: false } };
export const dynamic = "force-dynamic";


export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-sky/10 bg-abyss/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2">
          <Link href="/admin" className="flex items-center gap-2">
            <Image src="/logo-96.webp" alt="" width={36} height={36} className="h-9 w-9" />
            <span className="display text-xl text-ball">Painel</span>
          </Link>
          <AdminNav />
          <form action={signOutAction} className="shrink-0">
            <span className="mr-2 hidden text-xs text-sky/60 lg:inline">{admin.name}</span>
            <button className="btn btn-ghost px-3 py-1.5 text-xs" title={admin.email}>
              Sair
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-5">{children}</main>
    </>
  );
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { firstParam } from "@/lib/url";
import { SignInForm } from "../auth-forms";

export const metadata: Metadata = { title: "Entrar" };

export default async function SignInPage({ searchParams }: PageProps<"/entrar">) {
  const user = await getSessionUser();
  if (user) redirect(user.role === "admin" ? "/admin" : "/minha-conta");
  const next = firstParam((await searchParams).next);
  return (
    <div className="mx-auto max-w-md space-y-5">
      <div>
        <h1 className="display text-4xl text-white">Entrar</h1>
        <p className="text-sky/70">Acesse sua conta para se inscrever e acompanhar o pagamento.</p>
      </div>
      <div className="card p-5">
        <SignInForm next={next} />
      </div>
    </div>
  );
}

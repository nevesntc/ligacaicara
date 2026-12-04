import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { SignUpForm } from "../auth-forms";

export const metadata: Metadata = { title: "Criar conta" };

export default async function SignUpPage() {
  if (await getSessionUser()) redirect("/minha-conta");
  return (
    <div className="mx-auto max-w-lg space-y-5">
      <div>
        <h1 className="display text-4xl text-white">Criar conta</h1>
        <p className="text-sky/70">Cada atleta faz sua própria conta e inscrição. A organização monta as duplas depois do pagamento.</p>
      </div>
      <div className="card p-5">
        <SignUpForm />
      </div>
    </div>
  );
}

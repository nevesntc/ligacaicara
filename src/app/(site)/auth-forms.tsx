"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage, type FormState } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { signInAction, signUpAction } from "./auth-actions";

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-semibold text-sky">{label}</span>
      {children}
      {hint && <span className="block text-xs text-sky/50">{hint}</span>}
    </label>
  );
}

export function SignInForm({ next }: { next?: string }) {
  const [state, action] = useActionState<FormState, FormData>(signInAction, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label="E-mail">
        <input className="input" type="email" name="email" autoComplete="email" required />
      </Field>
      <Field label="Senha">
        <input className="input" type="password" name="password" autoComplete="current-password" required />
      </Field>
      <FormMessage state={state} />
      <SubmitButton className="btn btn-primary w-full" pendingText="Entrando...">
        Entrar
      </SubmitButton>
      <p className="text-center text-sm text-sky/70">
        Ainda não tem conta?{" "}
        <Link href="/cadastro" className="font-bold text-ball underline-offset-4 hover:underline">
          Cadastre-se
        </Link>
      </p>
    </form>
  );
}

export function SignUpForm() {
  const [state, action] = useActionState<FormState, FormData>(signUpAction, {});
  return (
    <form action={action} className="space-y-4">
      <Field label="Nome completo">
        <input className="input" name="name" autoComplete="name" required minLength={3} maxLength={80} />
      </Field>
      <Field label="E-mail">
        <input className="input" type="email" name="email" autoComplete="email" required maxLength={160} />
      </Field>
      <Field label="Celular (WhatsApp)" hint="Opcional — usado só para avisos do torneio.">
        <input className="input" type="tel" name="phone" autoComplete="tel" inputMode="tel" placeholder="(12) 99999-9999" maxLength={20} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Senha" hint="Mínimo de 8 caracteres, com letras e números.">
          <input className="input" type="password" name="password" autoComplete="new-password" required minLength={8} />
        </Field>
        <Field label="Confirme a senha">
          <input className="input" type="password" name="confirmPassword" autoComplete="new-password" required minLength={8} />
        </Field>
      </div>
      <label className="flex items-start gap-3 rounded-xl border border-sky/15 bg-abyss/50 p-3 text-sm text-sky/90">
        <input type="checkbox" name="consent" required className="mt-1 h-4 w-4 accent-ball" />
        <span>
          Li e concordo com a{" "}
          <Link href="/privacidade" target="_blank" className="font-bold text-ball underline">
            Política de Privacidade
          </Link>{" "}
          e autorizo o uso dos meus dados para inscrição e organização do torneio, conforme a LGPD (Lei 13.709/2018).
        </span>
      </label>
      <FormMessage state={state} />
      <SubmitButton className="btn btn-primary w-full" pendingText="Criando conta...">
        Criar conta
      </SubmitButton>
      <p className="text-center text-sm text-sky/70">
        Já tem conta?{" "}
        <Link href="/entrar" className="font-bold text-ball underline-offset-4 hover:underline">
          Entrar
        </Link>
      </p>
    </form>
  );
}

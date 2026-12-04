"use client";

import { useActionState } from "react";
import { FormMessage, type FormState } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatMoney } from "@/lib/format";
import { changePasswordAction, deleteAccountAction, enrollAction, payAction, updateProfileAction } from "./actions";
import { PartnerPicker } from "./partner-picker";

export function PayButton({ registrationId }: { registrationId: string }) {
  const [state, action] = useActionState<FormState, FormData>(payAction, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="registrationId" value={registrationId} />
      <SubmitButton className="btn btn-primary w-full text-sm" pendingText="Abrindo pagamento...">
        Pagar com Mercado Pago
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export interface EnrollOption {
  id: string;
  name: string;
  when: string;
  priceCents: number;
}

export function EnrollForm({ options }: { options: EnrollOption[] }) {
  const [state, action] = useActionState<FormState, FormData>(enrollAction, {});
  return (
    <form action={action} className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-semibold text-sky">Escolha a categoria</legend>
        {options.map((o, i) => (
          <label
            key={o.id}
            className="flex cursor-pointer items-center gap-3 rounded-xl border border-sky/15 bg-abyss/50 p-3 has-[:checked]:border-ball has-[:checked]:bg-ball/10"
          >
            <input type="radio" name="categoryId" value={o.id} defaultChecked={i === 0} required className="h-4 w-4 accent-ball" />
            <span className="flex-1">
              <span className="block font-bold text-white">{o.name}</span>
              <span className="text-sm text-sky/70">{o.when}</span>
            </span>
            <span className="display text-xl text-ball">{formatMoney(o.priceCents)}</span>
          </label>
        ))}
      </fieldset>
      <div className="space-y-1.5">
        <span className="block text-sm font-semibold text-sky">Com quem você vai jogar?</span>
        <PartnerPicker />
        <span className="block text-xs text-sky/50">
          Se seu parceiro(a) já tem conta, escolha na lista. Se não, escreva o nome completo. Ele(a) também precisa fazer a própria inscrição e
          pagamento; a organização confere e confirma a dupla.
        </span>
      </div>
      <FormMessage state={state} />
      <SubmitButton className="btn btn-primary w-full" pendingText="Gerando pagamento...">
        Continuar para o pagamento
      </SubmitButton>
    </form>
  );
}

export function ProfileForm({ name, phone }: { name: string; phone: string | null }) {
  const [state, action] = useActionState<FormState, FormData>(updateProfileAction, {});
  return (
    <form action={action} className="space-y-3">
      <input className="input" name="name" defaultValue={name} required minLength={3} maxLength={80} aria-label="Nome" />
      <input className="input" name="phone" defaultValue={phone ?? ""} placeholder="Celular" maxLength={20} aria-label="Celular" />
      <FormMessage state={state} />
      <SubmitButton className="btn btn-ghost w-full">Salvar dados</SubmitButton>
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(changePasswordAction, {});
  return (
    <form action={action} className="space-y-3">
      <input className="input" type="password" name="current" placeholder="Senha atual" autoComplete="current-password" required />
      <input className="input" type="password" name="next" placeholder="Nova senha" autoComplete="new-password" required minLength={8} />
      <input className="input" type="password" name="confirm" placeholder="Confirme a nova senha" autoComplete="new-password" required />
      <FormMessage state={state} />
      <SubmitButton className="btn btn-ghost w-full">Trocar senha</SubmitButton>
    </form>
  );
}

export function DeleteAccountForm() {
  const [state, action] = useActionState<FormState, FormData>(deleteAccountAction, {});
  return (
    <form action={action} className="space-y-3">
      <p className="text-sm text-sky/70">
        Apaga sua conta e seus dados pessoais. Inscrições já pagas ficam guardadas de forma anônima, por obrigação contábil.
      </p>
      <input className="input" name="confirm" placeholder='Digite "EXCLUIR" para confirmar' autoComplete="off" />
      <FormMessage state={state} />
      <SubmitButton className="btn btn-danger w-full" pendingText="Excluindo...">
        Excluir minha conta
      </SubmitButton>
    </form>
  );
}

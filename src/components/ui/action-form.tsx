"use client";

import { useActionState } from "react";
import { FormMessage, type FormState } from "./form-message";

/** Formulário ligado a uma Server Action que devolve FormState (mostra erro/sucesso). */
export function ActionForm({
  action,
  children,
  className,
  messagePosition = "bottom",
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  children: React.ReactNode;
  className?: string;
  messagePosition?: "top" | "bottom";
}) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className={className}>
      {messagePosition === "top" && <FormMessage state={state} />}
      {children}
      {messagePosition === "bottom" && <FormMessage state={state} />}
    </form>
  );
}

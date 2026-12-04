"use client";

import { useFormStatus } from "react-dom";

/** Botão de envio que desabilita e mostra "Salvando..." enquanto a ação roda. */
export function SubmitButton({
  children,
  pendingText = "Salvando...",
  className = "btn btn-primary",
  confirm,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { pendingText?: string; confirm?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={className}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      {...rest}
    >
      {pending ? pendingText : children}
    </button>
  );
}

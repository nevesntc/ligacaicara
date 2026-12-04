"use server";

import { redirect } from "next/navigation";
import { createSession, destroySession } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/guards";
import type { FormState } from "@/components/ui/form-message";
import { authenticate, registerParticipant } from "@/lib/services/accounts";
import { DomainError } from "@/lib/services/errors";
import { firstError, signInSchema, signUpSchema } from "@/lib/validation";

export async function signUpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { message: firstError(parsed.error) };
  try {
    const user = await registerParticipant(parsed.data);
    await createSession(user.id);
  } catch (error) {
    if (error instanceof DomainError) return { message: error.message };
    throw error;
  }
  redirect("/minha-conta/inscricao");
}

export async function signInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { message: firstError(parsed.error) };
  let destination: string;
  try {
    const user = await authenticate(parsed.data.email, parsed.data.password);
    await createSession(user.id);
    destination = safeNextPath(parsed.data.next, user.role === "admin" ? "/admin" : "/minha-conta");
  } catch (error) {
    if (error instanceof DomainError) return { message: error.message };
    throw error;
  }
  redirect(destination);
}

export async function signOutAction(): Promise<void> {
  await destroySession();
  redirect("/");
}

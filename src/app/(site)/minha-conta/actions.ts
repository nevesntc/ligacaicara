"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { destroySession } from "@/lib/auth/session";
import type { FormState } from "@/components/ui/form-message";
import { changePassword, deleteAccount, updateProfile } from "@/lib/services/accounts";
import { removePhoto, savePhoto } from "@/lib/services/photos";
import { DomainError } from "@/lib/services/errors";
import { cancelOwnRegistration, createRegistration, startCheckout } from "@/lib/services/registrations";
import { changePasswordSchema, enrollSchema, firstError, profileSchema, uuidSchema } from "@/lib/validation";

async function goToCheckout(registrationId: string, userId: string): Promise<FormState | never> {
  let url: string;
  try {
    url = await startCheckout(registrationId, userId);
  } catch (error) {
    if (error instanceof DomainError) return { message: error.message };
    console.error("[checkout]", error);
    return { message: "Não foi possível iniciar o pagamento agora. Tente novamente em instantes." };
  }
  redirect(url);
}

export async function enrollAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser("/minha-conta/inscricao");
  const parsed = enrollSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { message: firstError(parsed.error) };
  let registrationId: string;
  try {
    registrationId = await createRegistration(user.id, parsed.data.categoryId, {
      userId: parsed.data.partnerUserId,
      name: parsed.data.partnerName,
    });
  } catch (error) {
    if (error instanceof DomainError) return { message: error.message };
    throw error;
  }
  revalidatePath("/minha-conta");
  return goToCheckout(registrationId, user.id);
}

export async function payAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const id = uuidSchema.safeParse(formData.get("registrationId"));
  if (!id.success) return { message: "Inscrição inválida." };
  return goToCheckout(id.data, user.id);
}

export async function cancelRegistrationAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = uuidSchema.safeParse(formData.get("registrationId"));
  if (!id.success) return;
  try {
    await cancelOwnRegistration(id.data, user.id);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
  }
  revalidatePath("/minha-conta");
}

export async function updateProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = profileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { message: firstError(parsed.error) };
  await updateProfile(user.id, parsed.data);
  revalidatePath("/minha-conta");
  return { ok: true, message: "Dados atualizados." };
}

export async function changePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = changePasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { message: firstError(parsed.error) };
  try {
    await changePassword(user.id, parsed.data.current, parsed.data.next);
  } catch (error) {
    if (error instanceof DomainError) return { message: error.message };
    throw error;
  }
  // Todas as sessões foram encerradas por segurança: pede login de novo.
  await destroySession();
  redirect("/entrar?next=/minha-conta");
}

export async function deleteAccountAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (formData.get("confirm") !== "EXCLUIR") return { message: 'Digite EXCLUIR para confirmar.' };
  try {
    await deleteAccount(user.id);
  } catch (error) {
    if (error instanceof DomainError) return { message: error.message };
    throw error;
  }
  await destroySession();
  redirect("/?conta=excluida");
}

export async function uploadPhotoAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const file = formData.get("photo");
  if (!(file instanceof File)) return { message: "Escolha uma imagem." };
  try {
    await savePhoto(user.id, file);
  } catch (error) {
    if (error instanceof DomainError) return { message: error.message };
    throw error;
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Foto atualizada!" };
}

export async function removePhotoAction(): Promise<FormState> {
  const user = await requireUser();
  await removePhoto(user.id);
  revalidatePath("/", "layout");
  return { ok: true, message: "Foto removida." };
}

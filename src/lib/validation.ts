import { z } from "zod";

/** Esquemas de validação compartilhados pelas Server Actions. */
const trimmed = z.string().trim();
const optionalText = (max: number) =>
  trimmed
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));

export const passwordSchema = z
  .string()
  .min(8, "A senha precisa ter pelo menos 8 caracteres.")
  .max(128, "Senha muito longa.")
  .regex(/[A-Za-z]/, "A senha precisa ter letras.")
  .regex(/[0-9]/, "A senha precisa ter números.");

export const signUpSchema = z
  .object({
    name: trimmed.min(3, "Informe seu nome completo.").max(80),
    email: trimmed.toLowerCase().email("E-mail inválido.").max(160),
    phone: trimmed
      .max(20)
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => !v || /^[\d\s()+-]{10,20}$/.test(v), "Telefone inválido."),
    password: passwordSchema,
    confirmPassword: z.string(),
    consent: z.literal("on", { message: "É preciso aceitar a política de privacidade." }),
  })
  .refine((d) => d.password === d.confirmPassword, { message: "As senhas não conferem.", path: ["confirmPassword"] });

/** Cadastro de atleta pelo admin: mesmos campos e regras do cadastro do site. */
export const adminCreateAthleteSchema = z
  .object({
    name: trimmed.min(3, "Informe o nome completo.").max(80),
    email: trimmed.toLowerCase().email("E-mail inválido.").max(160),
    phone: trimmed
      .max(20)
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => !v || /^[\d\s()+-]{10,20}$/.test(v), "Telefone inválido."),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, { message: "As senhas não conferem.", path: ["confirmPassword"] });

export const signInSchema = z.object({
  email: trimmed.toLowerCase().email("E-mail inválido."),
  password: z.string().min(1, "Informe a senha.").max(128),
  next: z.string().optional(),
});

export const uuidSchema = z.string().uuid();

export const enrollSchema = z.object({
  categoryId: uuidSchema,
  partnerUserId: z
    .string()
    .optional()
    .transform((v) => (v ? v : null))
    .pipe(uuidSchema.nullable()),
  partnerName: optionalText(80),
});

export const profileSchema = z.object({
  name: trimmed.min(3, "Informe seu nome completo.").max(80),
  phone: optionalText(20),
});

export const changePasswordSchema = z
  .object({ current: z.string().min(1), next: passwordSchema, confirm: z.string() })
  .refine((d) => d.next === d.confirm, { message: "As senhas não conferem.", path: ["confirm"] });

/** Inteiro opcional vindo de formulário ("" → null). */
export const optionalInt = (min = -999, max = 999) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v.trim() === "" ? null : Number(v)))
    .refine((v) => v === null || (Number.isInteger(v) && v >= min && v <= max), "Número inválido.");

export const intWithDefault = (min = -999, max = 999) =>
  optionalInt(min, max).transform((v) => v ?? 0);

export const firstError = (error: z.ZodError) => error.issues[0]?.message ?? "Dados inválidos.";

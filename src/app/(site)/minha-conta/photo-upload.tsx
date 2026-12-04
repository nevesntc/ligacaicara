"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { Avatar } from "@/components/ui/avatar";
import { FormMessage, type FormState } from "@/components/ui/form-message";
import { removePhotoAction, uploadPhotoAction } from "./actions";

const SIZE = 320;

/** Recorta o centro da imagem em quadrado e reduz para 320px (WEBP, ou JPEG se o navegador não suportar). */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();
  const toBlob = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
  const webp = await toBlob("image/webp");
  if (webp && webp.type === "image/webp") return webp;
  const jpeg = await toBlob("image/jpeg");
  if (!jpeg) throw new Error("Não foi possível processar a imagem.");
  return jpeg;
}

export function PhotoUpload({ name, photoUrl }: { name: string; photoUrl: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [state, upload] = useActionState<FormState, FormData>(uploadPhotoAction, {});
  const [removeState, remove] = useActionState<FormState>(removePhotoAction, {});
  const [pending, startTransition] = useTransition();

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setLocalError(null);
    if (!file.type.startsWith("image/")) return setLocalError("Escolha um arquivo de imagem.");
    try {
      const blob = await shrink(file);
      setPreview(URL.createObjectURL(blob));
      const data = new FormData();
      data.set("photo", new File([blob], "foto", { type: blob.type }));
      startTransition(() => upload(data));
    } catch {
      setLocalError("Não foi possível ler essa imagem. Tente outra foto.");
    } finally {
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="group relative rounded-full"
        aria-label="Trocar foto de perfil"
        disabled={pending}
      >
        <Avatar player={{ name, photoUrl: preview ?? photoUrl }} size="lg" className="ring-4 ring-ball/70" />
        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 text-xs font-bold text-white opacity-0 transition group-hover:opacity-100">
          {pending ? "Enviando..." : "Trocar foto"}
        </span>
      </button>
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      <div className="flex gap-2">
        <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => input.current?.click()} disabled={pending}>
          {photoUrl ? "Trocar foto" : "Adicionar foto"}
        </button>
        {photoUrl && (
          <button
            type="button"
            className="btn btn-ghost px-3 py-1.5 text-xs"
            disabled={pending}
            onClick={() => {
              setPreview(null);
              startTransition(() => remove());
            }}
          >
            Remover
          </button>
        )}
      </div>
      {localError && <FormMessage state={{ message: localError }} />}
      <FormMessage state={removeState.message ? removeState : state} />
      <p className="text-[11px] text-sky/50">A foto aparece ao lado do seu nome nas tabelas do torneio.</p>
    </div>
  );
}

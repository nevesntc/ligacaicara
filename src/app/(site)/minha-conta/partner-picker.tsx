"use client";

import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import type { PlayerInfo } from "@/lib/domain/types";

type Athlete = PlayerInfo & { id: string };

/**
 * Escolha do parceiro(a): busca atletas cadastrados pelo nome ou,
 * se a pessoa ainda não tem conta, usa o nome completo digitado.
 */
export function PartnerPicker() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Athlete[]>([]);
  const [selected, setSelected] = useState<Athlete | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selected || query.trim().length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/atletas?busca=${encodeURIComponent(query.trim())}`, { signal: controller.signal });
        if (res.ok) setResults(await res.json());
      } catch {
        /* busca cancelada */
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, selected]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  if (selected) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-ball/60 bg-ball/10 p-2.5">
        <input type="hidden" name="partnerUserId" value={selected.id} />
        <Avatar player={selected} size="md" />
        <span className="flex-1">
          <span className="block font-bold text-white">{selected.name}</span>
          <span className="text-xs text-emerald-300">Atleta cadastrado ✓</span>
        </span>
        <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => setSelected(null)}>
          Trocar
        </button>
      </div>
    );
  }

  const showList = open && query.trim().length >= 2;
  return (
    <div ref={box} className="relative">
      <input
        className="input"
        name="partnerName"
        value={query}
        maxLength={80}
        autoComplete="off"
        placeholder="Digite o nome do seu parceiro(a)"
        role="combobox"
        aria-expanded={showList}
        aria-controls="partner-results"
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          if (e.target.value.trim().length < 2) setResults([]);
        }}
        onFocus={() => setOpen(true)}
      />
      {showList && (
        <ul id="partner-results" role="listbox" className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-sky/20 bg-navy-950 p-1 shadow-2xl">
          {loading && results.length === 0 && <li className="px-3 py-2 text-sm text-sky/60">Buscando...</li>}
          {results.map((a) => (
            <li key={a.id} role="option" aria-selected={false}>
              <button
                type="button"
                className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-navy-800"
                onClick={() => {
                  setSelected(a);
                  setOpen(false);
                }}
              >
                <Avatar player={a} size="sm" />
                <span className="font-semibold text-white">{a.name}</span>
              </button>
            </li>
          ))}
          {!loading && (
            <li className="px-3 py-2 text-xs text-sky/60">
              {results.length === 0 ? "Ninguém cadastrado com esse nome. " : "Não achou? "}
              Tudo bem: vamos usar o nome “{query.trim()}” e a organização confirma a dupla.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** Área do chaveamento com rolagem horizontal e controles de zoom (−, +, ajustar à tela). */
export function BracketZoom({ children }: { children: React.ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [size, setSize] = useState({ w: 0, h: 0 });

  const fit = () => {
    if (!outer.current || !inner.current) return;
    const style = getComputedStyle(outer.current);
    const available = outer.current.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 2;
    const natural = inner.current.scrollWidth;
    setScale(Math.min(1, Math.max(0.35, available / natural)));
  };

  useLayoutEffect(() => {
    if (!inner.current) return;
    setSize({ w: inner.current.scrollWidth, h: inner.current.scrollHeight });
  }, [children]);

  useEffect(() => {
    fit();
  }, []);

  const clamp = (value: number) => Math.min(1.6, Math.max(0.35, Math.round(value * 100) / 100));

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button type="button" className="btn btn-ghost h-10 w-10 p-0 text-lg" onClick={() => setScale((s) => clamp(s - 0.1))} aria-label="Diminuir zoom">
          −
        </button>
        <span className="w-14 text-center text-sm text-sky/70">{Math.round(scale * 100)}%</span>
        <button type="button" className="btn btn-ghost h-10 w-10 p-0 text-lg" onClick={() => setScale((s) => clamp(s + 0.1))} aria-label="Aumentar zoom">
          +
        </button>
        <button type="button" className="btn btn-primary h-10 text-sm" onClick={fit}>
          Ajustar à tela
        </button>
      </div>
      <div ref={outer} className="card overflow-auto p-3">
        <div style={{ width: size.w ? size.w * scale : undefined, height: size.h ? size.h * scale : undefined }}>
          <div ref={inner} className="w-max origin-top-left" style={{ transform: `scale(${scale})` }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

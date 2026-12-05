import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/guards";
import { capitalize, formatDayMonth, formatWeekday } from "@/lib/format";
import { listActiveCategoriesWithEvent } from "@/lib/services/catalog";
import { listUserRegistrations } from "@/lib/services/registrations";
import { PillTabs } from "@/components/ui/pill-tabs";
import { firstParam } from "@/lib/url";
import { EnrollForm } from "../forms";

export const metadata: Metadata = { title: "Inscrição" };

export default async function EnrollPage({ searchParams }: PageProps<"/minha-conta/inscricao">) {
  const user = await requireUser("/minha-conta/inscricao");
  if (user.role === "admin") {
    return (
      <div className="card mx-auto max-w-xl space-y-3 p-6 text-center">
        <h1 className="display text-3xl text-white">Conta de organizador</h1>
        <p className="text-sky/70">Contas de admin só organizam os torneios: não fazem inscrição nem entram em duplas.</p>
        <Link href="/admin" className="btn btn-primary">
          Ir para o painel
        </Link>
      </div>
    );
  }
  const [categories, regs] = await Promise.all([listActiveCategoriesWithEvent(), listUserRegistrations(user.id)]);
  const paidSlugs = new Set(regs.filter((r) => r.status === "paid").map((r) => r.categorySlug));

  const open = categories.filter((c) => c.registrationOpen && c.status === "upcoming" && c.priceCents > 0 && !paidSlugs.has(c.slug));

  // Cada evento tem as suas categorias, valores e checkout. Com mais de um aberto, o atleta escolhe o evento primeiro.
  const events = [...new Map(open.map((c) => [c.tournamentSlug, { slug: c.tournamentSlug, name: c.tournamentName }])).values()];
  const wanted = firstParam((await searchParams).evento);
  const event = events.find((e) => e.slug === wanted) ?? events[0];
  const options = open
    .filter((c) => c.tournamentSlug === event?.slug)
    .map((c) => ({
      id: c.id,
      name: c.name,
      when: `${capitalize(formatWeekday(c.day))} ${formatDayMonth(c.day)} · ${c.startTime}`,
      priceCents: c.priceCents,
    }));

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div>
        <Link href="/minha-conta" className="text-sm text-sky/70 hover:text-white">
          ← Minha conta
        </Link>
        <h1 className="display mt-1 text-4xl text-white">Inscrição no torneio</h1>
        <p className="text-sky/70">
          A inscrição é individual. Depois do pagamento confirmado, a organização forma as duplas e sorteia os grupos.
        </p>
      </div>
      {events.length > 1 && (
        <PillTabs
          label="Escolha o evento"
          items={events.map((e) => ({ href: `/minha-conta/inscricao?evento=${e.slug}`, label: e.name, active: e.slug === event?.slug }))}
        />
      )}
      <div className="card space-y-4 p-5">
        {event && (
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-gold">Evento</p>
            <p className="display text-2xl text-white">{event.name}</p>
          </div>
        )}
        {options.length > 0 ? (
          <EnrollForm key={event?.slug} options={options} />
        ) : (
          <p className="text-sky/70">Nenhuma categoria com inscrições abertas para você no momento.</p>
        )}
      </div>
      <p className="text-center text-xs text-sky/50">Pagamento processado com segurança pelo Mercado Pago (Pix, cartão ou boleto).</p>
    </div>
  );
}

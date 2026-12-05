import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/guards";
import { capitalize, formatDayMonth, formatWeekday } from "@/lib/format";
import { listActiveCategoriesWithEvent } from "@/lib/services/catalog";
import { listUserRegistrations } from "@/lib/services/registrations";
import { EnrollForm } from "../forms";

export const metadata: Metadata = { title: "Inscrição" };

export default async function EnrollPage() {
  const user = await requireUser("/minha-conta/inscricao");
  const [categories, regs] = await Promise.all([listActiveCategoriesWithEvent(), listUserRegistrations(user.id)]);
  const paidSlugs = new Set(regs.filter((r) => r.status === "paid").map((r) => r.categorySlug));

  const open = categories.filter((c) => c.registrationOpen && c.status === "upcoming" && c.priceCents > 0 && !paidSlugs.has(c.slug));
  // Com mais de um evento aberto, o nome do evento entra no rótulo da categoria.
  const multipleEvents = new Set(open.map((c) => c.tournamentId)).size > 1;
  const options = open
    .map((c) => ({
      id: c.id,
      name: multipleEvents ? `${c.tournamentName} · ${c.name}` : c.name,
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
      <div className="card p-5">
        {options.length > 0 ? (
          <EnrollForm options={options} />
        ) : (
          <p className="text-sky/70">Nenhuma categoria com inscrições abertas para você no momento.</p>
        )}
      </div>
      <p className="text-center text-xs text-sky/50">Pagamento processado com segurança pelo Mercado Pago (Pix, cartão ou boleto).</p>
    </div>
  );
}

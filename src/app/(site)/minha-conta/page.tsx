import type { Metadata } from "next";
import Link from "next/link";
import { RegistrationStatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireUser } from "@/lib/auth/guards";
import { capitalize, formatDateTime, formatDayMonth, formatMoney, formatWeekday } from "@/lib/format";
import { getUser } from "@/lib/services/accounts";
import { listUserRegistrations } from "@/lib/services/registrations";
import { signOutAction } from "../auth-actions";
import { cancelRegistrationAction } from "./actions";
import { ChangePasswordForm, DeleteAccountForm, PayButton, ProfileForm } from "./forms";

export const metadata: Metadata = { title: "Minha conta" };

export default async function AccountPage() {
  const session = await requireUser();
  const [user, regs] = await Promise.all([getUser(session.id), listUserRegistrations(session.id)]);
  if (!user) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-sky/70">Olá,</p>
          <h1 className="display text-4xl text-white">{user.name}</h1>
        </div>
        <form action={signOutAction}>
          <button className="btn btn-ghost text-sm">Sair</button>
        </form>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="display text-2xl text-ball">Minhas inscrições</h2>
          <Link href="/minha-conta/inscricao" className="btn btn-primary text-sm">
            + Nova inscrição
          </Link>
        </div>
        {regs.length === 0 && (
          <p className="card p-5 text-sky/70">
            Você ainda não se inscreveu em nenhuma categoria.{" "}
            <Link href="/minha-conta/inscricao" className="font-bold text-ball underline">
              Inscreva-se agora
            </Link>
            .
          </p>
        )}
        <ul className="grid gap-3 md:grid-cols-2">
          {regs.map((r) => (
            <li key={r.id} className="card space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <Link href={`/categoria/${r.categorySlug}`} className="text-lg font-bold text-white hover:text-ball">
                    {r.categoryName}
                  </Link>
                  <p className="text-sm text-sky/70">
                    {capitalize(formatWeekday(r.categoryDay))} {formatDayMonth(r.categoryDay)} · {r.categoryTime} · {formatMoney(r.amountCents)}
                  </p>
                  {r.partnerName && <p className="text-sm text-sky/70">Parceiro(a): {r.partnerName}</p>}
                </div>
                <RegistrationStatusBadge status={r.status} />
              </div>
              {r.status === "paid" && <p className="text-sm text-emerald-300">Pagamento confirmado em {formatDateTime(r.paidAt)}. Nos vemos na areia! 🏐</p>}
              {r.status === "pending" && (
                <div className="space-y-2">
                  <PayButton registrationId={r.id} />
                  <form action={cancelRegistrationAction}>
                    <input type="hidden" name="registrationId" value={r.id} />
                    <SubmitButton className="w-full text-center text-xs text-sky/60 underline" pendingText="Cancelando..." confirm="Cancelar esta inscrição?">
                      Cancelar inscrição
                    </SubmitButton>
                  </form>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <div className="card space-y-3 p-4">
          <h2 className="font-bold text-white">Meus dados</h2>
          <p className="text-sm text-sky/70">{user.email}</p>
          <ProfileForm name={user.name} phone={user.phone} />
        </div>
        <div className="card space-y-3 p-4">
          <h2 className="font-bold text-white">Segurança</h2>
          <ChangePasswordForm />
        </div>
        <div className="card space-y-3 p-4">
          <h2 className="font-bold text-white">Privacidade (LGPD)</h2>
          <a href="/api/minha-conta/dados" className="btn btn-ghost w-full text-sm">
            Baixar meus dados
          </a>
          <DeleteAccountForm />
        </div>
      </section>
    </div>
  );
}

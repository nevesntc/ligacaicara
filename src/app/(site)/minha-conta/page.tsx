import type { Metadata } from "next";
import Link from "next/link";
import { PairAvatars } from "@/components/ui/avatar";
import { RegistrationStatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireUser } from "@/lib/auth/guards";
import { photoUrl } from "@/lib/domain/image";
import { capitalize, formatDateTime, formatDayMonth, formatMoney, formatWeekday } from "@/lib/format";
import { getUser } from "@/lib/services/accounts";
import { getAthleteHistory } from "@/lib/services/athlete-history";
import { signOutAction } from "../auth-actions";
import { cancelRegistrationAction } from "./actions";
import { ChangePasswordForm, DeleteAccountForm, PayButton, ProfileForm } from "./forms";
import { PhotoUpload } from "./photo-upload";

export const metadata: Metadata = { title: "Minha conta" };

type HistoryItem = Awaited<ReturnType<typeof getAthleteHistory>>[number];

export default async function AccountPage() {
  const session = await requireUser();
  const [user, history] = await Promise.all([getUser(session.id), getAthleteHistory(session.id)]);
  if (!user) return null;

  const active = history.filter((h) => h.categoryStatus !== "finished" && h.status !== "cancelled" && h.status !== "refunded");
  const past = history.filter((h) => h.categoryStatus === "finished" || h.status === "cancelled" || h.status === "refunded");
  const played = history.filter((h) => h.pairName);
  const podiums = history.filter((h) => h.placement?.podium).length;

  return (
    <div className="space-y-6">
      <section className="card relative overflow-hidden p-5">
        <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-ball/10 blur-3xl" />
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
          <PhotoUpload name={user.name} photoUrl={photoUrl(user.id, user.photoUpdatedAt)} />
          <div className="flex-1 space-y-1 text-center sm:text-left">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold">Atleta</p>
            <h1 className="display text-4xl leading-none text-white">{user.name}</h1>
            <p className="text-sm text-sky/70">{user.email}</p>
            {user.phone && <p className="text-sm text-sky/70">{user.phone}</p>}
            <div className="flex justify-center gap-6 pt-2 sm:justify-start">
              {[
                ["Inscrições", history.length],
                ["Torneios jogados", played.length],
                ["Pódios", podiums],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="display text-3xl text-ball">{value}</p>
                  <p className="text-[11px] uppercase tracking-wide text-sky/60">{label}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Link href="/minha-conta/inscricao" className="btn btn-primary text-sm">
              + Inscrever-se em torneio
            </Link>
            <form action={signOutAction}>
              <button className="btn btn-ghost w-full text-sm">Sair</button>
            </form>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="display text-2xl text-ball">Minhas inscrições</h2>
        {active.length === 0 && (
          <p className="card p-5 text-sky/70">
            Nenhuma inscrição em andamento.{" "}
            <Link href="/minha-conta/inscricao" className="font-bold text-ball underline">
              Inscreva-se no próximo torneio
            </Link>
            .
          </p>
        )}
        <ul className="grid gap-3 md:grid-cols-2">
          {active.map((r) => (
            <RegistrationCard key={r.id} item={r} />
          ))}
        </ul>
      </section>

      {past.length > 0 && (
        <section className="space-y-3">
          <h2 className="display text-2xl text-ball">Histórico</h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {past.map((r) => (
              <RegistrationCard key={r.id} item={r} />
            ))}
          </ul>
        </section>
      )}

      <section className="grid gap-4 md:grid-cols-3">
        <div className="card space-y-3 p-4">
          <h2 className="font-bold text-white">Meus dados</h2>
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

function RegistrationCard({ item: r }: { item: HistoryItem }) {
  const confirmed = r.confirmedAt !== null;
  return (
    <li className={`card space-y-3 p-4 ${r.placement?.podium ? "border-ball/50" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-widest text-gold">{r.tournamentName}</p>
          <Link href={`/categoria/${r.categorySlug}`} className="text-lg font-bold text-white hover:text-ball">
            {r.categoryName}
          </Link>
          <p className="text-sm text-sky/70">
            {capitalize(formatWeekday(r.categoryDay))} {formatDayMonth(r.categoryDay)} · {r.categoryTime} · {formatMoney(r.amountCents)}
          </p>
        </div>
        <RegistrationStatusBadge status={r.status} confirmed={confirmed} />
      </div>

      {r.pairName ? (
        <div className="flex items-center gap-3 rounded-xl bg-abyss/50 p-2.5">
          <PairAvatars players={r.partners} size="md" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-white">{r.pairName}</p>
            <p className="text-xs text-sky/60">
              {r.record && `${r.record.wins} vitória(s) · ${r.record.losses} derrota(s)`}
            </p>
          </div>
          {r.placement && (
            <div className="text-right">
              <p className="display text-2xl text-ball">{r.placement.position}º</p>
              <p className="text-[10px] uppercase text-sky/60">{r.placement.label}</p>
            </div>
          )}
        </div>
      ) : (
        r.partnerName && <p className="text-sm text-sky/70">Parceiro(a) indicado: {r.partnerName}</p>
      )}

      {r.status === "paid" && !confirmed && (
        <p className="text-sm text-sky">Pagamento recebido em {formatDateTime(r.paidAt)}. A organização está conferindo sua dupla.</p>
      )}
      {r.status === "paid" && confirmed && !r.pairName && <p className="text-sm text-emerald-300">Inscrição confirmada. Nos vemos na areia! 🏐</p>}
      {r.status === "pending" && r.categoryStatus === "upcoming" && (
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
  );
}

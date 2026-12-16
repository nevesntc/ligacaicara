import { Avatar, PairAvatars } from "@/components/ui/avatar";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { CategoryBoard } from "@/lib/services/board";
import { suggestPairs, type UnpairedRegistration } from "@/lib/services/competition";
import { assignPairPlayerAction, createPairAction, deletePairAction, enrollAthleteAction, setRegistrationStatusAction, updatePairAction } from "@/app/admin/actions";
import type { PlayerInfo } from "@/lib/domain/types";
import { Field, Select } from "../fields";

/** Selo de pagamento do atleta dentro da dupla (só no painel). */
function PaymentChip({ status }: { status: PlayerInfo["paymentStatus"] }) {
  if (!status) return <span className="rounded bg-sky/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-sky/60">avulso</span>;
  if (status === "paid") return <span className="rounded bg-emerald-400/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">pago</span>;
  if (status === "pending") return <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">não pago</span>;
  return <span className="rounded bg-red-400/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-red-300">{status === "refunded" ? "reembolsado" : "cancelado"}</span>;
}

/**
 * Etapa 1: montar as duplas. No torneio oficial só entra quem tem inscrição paga
 * (pelo site ou baixa manual de quem pagou por fora).
 */
export function PairsAdminTab({
  board,
  unpaired,
  athletes,
}: {
  board: CategoryBoard;
  unpaired: UnpairedRegistration[];
  athletes: { id: string; name: string; email: string }[];
}) {
  const paidUnpaired = unpaired.filter((u) => u.status === "paid");
  const suggestions = suggestPairs(paidUnpaired);
  const athleteOptions = paidUnpaired.map((u) => ({
    value: u.id,
    label: `${u.name}${u.partnerName ? ` (quer jogar com ${u.partnerName})` : ""}`,
  }));
  const enrollOptions = athletes.map((a) => ({ value: a.id, label: `${a.name} · ${a.email}` }));
  const groupOptions = board.groups.map((g) => ({ value: g.id, label: `Grupo ${g.name}` }));

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <section className="space-y-4">
        {suggestions.length > 0 && (
          <div className="card space-y-2 border-ball/40 p-4">
            <h2 className="font-bold text-white">Duplas sugeridas ({suggestions.length})</h2>
            <p className="text-xs text-sky/60">Atletas que indicaram um ao outro (ou um indicou o outro) na inscrição.</p>
            {suggestions.map(([a, b]) => (
              <ActionForm key={a.id} action={createPairAction} className="flex items-center gap-3 rounded-xl bg-abyss/50 p-2">
                <input type="hidden" name="categoryId" value={board.category.id} />
                <input type="hidden" name="player1RegistrationId" value={a.id} />
                <input type="hidden" name="player2RegistrationId" value={b.id} />
                <PairAvatars players={[a, b]} size="sm" />
                <span className="min-w-0 flex-1 space-y-0.5 text-sm font-semibold text-white">
                  <span className="block truncate">
                    {a.name} + {b.name}
                  </span>
                </span>
                <SubmitButton className="btn btn-primary px-3 py-1.5 text-xs">Formar dupla</SubmitButton>
              </ActionForm>
            ))}
          </div>
        )}
        <div className="card space-y-3 p-4">
          <h2 className="font-bold text-white">Nova dupla</h2>
          <p className="text-sm text-sky/70">
            Escolha dois atletas com inscrição <b className="text-emerald-300">paga</b>. Quem pagou por fora: inscreva abaixo marcando “pago
            por fora” (ou marque como pago na lista). O nome é preenchido automaticamente se ficar em branco.
          </p>
          <ActionForm action={createPairAction} className="space-y-3">
            <input type="hidden" name="categoryId" value={board.category.id} />
            <Field label="Atleta 1">
              <Select name="player1RegistrationId" options={athleteOptions} placeholder="— escolher —" />
            </Field>
            <Field label="Atleta 2">
              <Select name="player2RegistrationId" options={athleteOptions} placeholder="— escolher —" />
            </Field>
            <div className="grid grid-cols-[1fr_6rem] gap-2">
              <Field label="Nome da dupla (opcional)">
                <input className="input" name="name" placeholder="Ex.: Ana e Bia" maxLength={80} />
              </Field>
              <Field label="Seed">
                <input className="input" name="seed" placeholder="A1" maxLength={6} />
              </Field>
            </div>
            <SubmitButton className="btn btn-primary w-full">Criar dupla</SubmitButton>
            <p className="text-xs text-sky/50">Para uma dupla fora do sistema (ex.: convidados), deixe os atletas em branco e preencha só o nome.</p>
          </ActionForm>
        </div>

        <ActionForm action={enrollAthleteAction} className="card space-y-3 p-4">
          <input type="hidden" name="categoryId" value={board.category.id} />
          <h2 className="font-bold text-white">Inscrever atleta cadastrado</h2>
          <p className="text-sm text-sky/70">
            Coloca um atleta do site nesta categoria. Ainda não tem conta? Cadastre em <a href="/admin/atletas" className="underline">Atletas</a>.
          </p>
          <Select name="userId" options={enrollOptions} placeholder="— escolher atleta —" />
          <label className="flex items-center gap-2 text-sm text-sky">
            <input type="checkbox" name="paid" defaultChecked className="h-4 w-4 accent-ball" /> Pago por fora (baixa manual)
          </label>
          <SubmitButton className="btn btn-ghost w-full">Inscrever</SubmitButton>
        </ActionForm>

        <div className="card space-y-2 p-4">
          <h2 className="font-bold text-white">Inscritos sem dupla ({unpaired.length})</h2>
          {unpaired.length === 0 && <p className="text-sm text-sky/60">Todos os inscritos já estão em duplas.</p>}
          <ul className="divide-y divide-sky/5 text-sm">
            {unpaired.map((u) => (
              <li key={u.id} className="flex items-center gap-2 py-1.5">
                <Avatar player={u} size="xs" />
                <span>
                  <span className="text-white">{u.name}</span> <PaymentChip status={u.status} />
                  {u.partnerName && (
                    <span className="text-sky/60">
                      {" "}
                      → quer jogar com {u.partnerName}
                      {u.partnerUserId ? " ✓" : " (sem cadastro)"}
                    </span>
                  )}
                </span>
                {u.status !== "paid" && (
                  <ActionForm action={setRegistrationStatusAction} className="ml-auto">
                    <input type="hidden" name="registrationId" value={u.id} />
                    <input type="hidden" name="status" value="paid" />
                    <SubmitButton className="btn btn-ghost px-2 py-1 text-[11px]" confirm={`Marcar ${u.name} como pago por fora?`}>
                      Marcar pago
                    </SubmitButton>
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-bold text-white">Duplas da categoria ({board.pairs.length})</h2>
        {board.pairs.length === 0 && <p className="card p-4 text-sm text-sky/60">Nenhuma dupla ainda.</p>}
        {board.pairs.map((pair) => (
          <div key={pair.id} className="card p-3">
            <ActionForm action={updatePairAction} className="grid grid-cols-[1fr_5rem] gap-2 sm:grid-cols-[1fr_5rem_9rem_auto]">
              <input type="hidden" name="pairId" value={pair.id} />
              <input type="hidden" name="finalPositionOverride" value={pair.finalPositionOverride ?? ""} />
              <input type="hidden" name="finalLabelOverride" value={pair.finalLabelOverride ?? ""} />
              <div className="flex items-center gap-2">
                <PairAvatars players={board.players.get(pair.id) ?? []} size="sm" />
                <input className="input py-2" name="name" defaultValue={pair.name} required aria-label="Nome da dupla" />
              </div>
              <input className="input py-2" name="seed" defaultValue={pair.seed ?? ""} placeholder="Seed" aria-label="Seed" />
              <Select name="groupId" defaultValue={pair.groupId} options={groupOptions} placeholder="Sem grupo" className="py-2" />
              <SubmitButton className="btn btn-primary py-2 text-sm">Salvar</SubmitButton>
            </ActionForm>
            <PairPlayers players={board.players.get(pair.id) ?? []} linked={[pair.player1RegistrationId, pair.player2RegistrationId].filter(Boolean).length} />
            {(!pair.player1RegistrationId || !pair.player2RegistrationId) && athleteOptions.length > 0 && (
              <ActionForm action={assignPairPlayerAction} className="mt-2 flex gap-2">
                <input type="hidden" name="pairId" value={pair.id} />
                <Select name="registrationId" options={athleteOptions} placeholder="— completar a dupla com —" className="py-2" />
                <SubmitButton className="btn btn-ghost shrink-0 py-2 text-xs">Adicionar</SubmitButton>
              </ActionForm>
            )}
            <ActionForm action={deletePairAction} className="mt-1 text-right">
              <input type="hidden" name="pairId" value={pair.id} />
              <SubmitButton className="text-xs text-red-300/80 underline" confirm={`Remover a dupla ${pair.name}? Os atletas voltam para a lista de sem dupla.`}>
                remover dupla
              </SubmitButton>
            </ActionForm>
          </div>
        ))}
      </section>
    </div>
  );
}

/** Atletas da dupla com o selo de pagamento. */
function PairPlayers({ players, linked }: { players: PlayerInfo[]; linked: number }) {
  if (linked === 0) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-sky/80">
      {players.map((p) => (
        <li key={p.name} className="flex items-center gap-1.5">
          {p.name} <PaymentChip status={p.paymentStatus} />
        </li>
      ))}
      {linked === 1 && <li className="font-semibold text-amber-300">falta 1 atleta</li>}
    </ul>
  );
}

import { CATEGORY_STATUS_LABEL, REGISTRATION_STATUS_LABEL } from "@/lib/format";
import type { CategoryStatus, RegistrationStatus } from "@/lib/db/schema";

const CATEGORY_STYLE: Record<CategoryStatus, string> = {
  upcoming: "bg-sky/10 text-sky ring-sky/30",
  in_progress: "bg-ball/15 text-ball ring-ball/40 animate-pulse",
  finished: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/30",
};

const REGISTRATION_STYLE: Record<RegistrationStatus | "awaiting", string> = {
  pending: "bg-amber-400/10 text-amber-300 ring-amber-400/30",
  awaiting: "bg-sky/10 text-sky ring-sky/40",
  paid: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/30",
  cancelled: "bg-red-400/10 text-red-300 ring-red-400/30",
  refunded: "bg-fuchsia-400/10 text-fuchsia-300 ring-fuchsia-400/30",
};

const base = "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ring-1 whitespace-nowrap";

export function CategoryStatusBadge({ status }: { status: CategoryStatus }) {
  return <span className={`${base} ${CATEGORY_STYLE[status]}`}>{CATEGORY_STATUS_LABEL[status]}</span>;
}

/** Pago sem conferência do admin aparece como "Pago · em confirmação". */
export function RegistrationStatusBadge({ status, confirmed }: { status: RegistrationStatus; confirmed: boolean }) {
  const key = status === "paid" && !confirmed ? "awaiting" : status;
  return <span className={`${base} ${REGISTRATION_STYLE[key]}`}>{REGISTRATION_STATUS_LABEL[key]}</span>;
}

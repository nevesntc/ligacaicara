import { redirect } from "next/navigation";

/** Endereço antigo do painel: agora há vários eventos. */
export default function LegacyEventPage() {
  redirect("/admin/eventos");
}

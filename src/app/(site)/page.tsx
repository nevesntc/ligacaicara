import Image from "next/image";
import { EventOverview, OtherEvents } from "@/components/tournament/event-overview";
import { getFeaturedTournament, listCategorySummaries, listTournaments } from "@/lib/services/catalog";
import { firstParam } from "@/lib/url";

export const dynamic = "force-dynamic";

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const dia = firstParam((await searchParams).dia);
  const [featured, events] = await Promise.all([getFeaturedTournament(), listTournaments()]);

  if (!featured) {
    return (
      <div className="card flex flex-col items-center gap-4 p-8 text-center">
        <Image src="/logo-320.webp" alt="Escudo da Liga Caiçara FTV" width={128} height={128} priority className="h-32 w-32" />
        <h1 className="display text-5xl text-white">Liga Caiçara FTV</h1>
        <p className="text-sky/70">Nenhum evento divulgado no momento. Volte em breve!</p>
      </div>
    );
  }

  const categories = await listCategorySummaries(featured.id);
  return (
    <div className="space-y-10">
      <EventOverview tournament={featured} categories={categories} dayParam={dia} basePath="/" />
      <OtherEvents events={events.filter((e) => e.id !== featured.id)} />
    </div>
  );
}

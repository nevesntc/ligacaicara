import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EventOverview } from "@/components/tournament/event-overview";
import { getTournamentBySlug, listCategorySummaries } from "@/lib/services/catalog";
import { firstParam } from "@/lib/url";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/evento/[slug]">): Promise<Metadata> {
  const event = await getTournamentBySlug((await params).slug);
  return { title: event && !event.archived ? event.name : "Evento" };
}

export default async function EventPage({ params, searchParams }: PageProps<"/evento/[slug]">) {
  const { slug } = await params;
  const event = await getTournamentBySlug(slug);
  if (!event || event.archived) notFound();
  const categories = await listCategorySummaries(event.id);
  return (
    <div className="space-y-4">
      <Link href="/" className="text-sm text-sky/70 hover:text-white">
        ← Início
      </Link>
      <EventOverview tournament={event} categories={categories} dayParam={firstParam((await searchParams).dia)} basePath={`/evento/${slug}`} />
    </div>
  );
}

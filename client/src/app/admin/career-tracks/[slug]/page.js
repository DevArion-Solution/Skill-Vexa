import { notFound } from "next/navigation";
import CareerTrackDetail from "@/components/dashboard/CareerTrackDetail";
import { siteConfig } from "@/config/SiteConfig";

export const metadata = { title: `Career Tracks — ${siteConfig.name}` };

export default async function Page({ params }) {
  const { slug } = await params;
  if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(slug)) notFound();
  return <CareerTrackDetail trackId={slug} />;
}

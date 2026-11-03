import { notFound } from "next/navigation";
import CareerPathDetails from "@/components/CareerPathDetails";
import FinalCTA from "@/components/FinalCTA";
import { siteConfig } from "@/config/SiteConfig";

export const metadata = { title: `Career Path — ${siteConfig.name}` };

export default async function CareerPathDetailsPage({ params }) {
  const { slug } = await params;
  if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(slug)) notFound();

  return (
    <>
      <CareerPathDetails key={slug} slug={slug} />
      <FinalCTA />
    </>
  );
}

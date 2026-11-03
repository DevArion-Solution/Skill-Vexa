import { notFound } from "next/navigation";
import ProjectPreview from "@/components/dashboard/ProjectPreview";
import { siteConfig } from "@/config/SiteConfig";

export const metadata = { title: `Projects — ${siteConfig.name}` };

export default async function Page({ params }) {
  const { slug } = await params;
  if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(slug)) notFound();
  return <ProjectPreview projectId={slug} />;
}

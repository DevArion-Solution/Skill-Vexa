import { notFound } from "next/navigation";
import SettingsPage from "@/components/dashboard/SettingsPage";
import { siteConfig } from "@/config/SiteConfig";

export const metadata = { title: `Settings — ${siteConfig.name}` };

export default async function Page({ params }) {
  const { tab } = await params;
  const id = tab?.[0] || "general";
  if ((tab && tab.length > 1) || !/^[a-z][a-z0-9-]{0,59}$/.test(id)) notFound();
  return <SettingsPage tab={id} />;
}

import { notFound } from "next/navigation";
import { ChannelDetail } from "@/components/dashboard/CommunityPages";
import { siteConfig } from "@/config/SiteConfig";

export const metadata = { title: `Channels — ${siteConfig.name}` };

export default async function Page({ params }) {
  const { channel } = await params;
  if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(channel)) notFound();
  return <ChannelDetail channelId={channel} />;
}

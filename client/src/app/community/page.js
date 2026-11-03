import FooterDestinationPage from "@/components/FooterDestinationPage";
import { siteConfig } from "@/config/SiteConfig";

export const metadata = {
  title: `Community — ${siteConfig.name}`,
  description: "Connect with learners, ask questions, and share your learning journey.",
};

export default function CommunityPage() {
  return <FooterDestinationPage page="community" />;
}

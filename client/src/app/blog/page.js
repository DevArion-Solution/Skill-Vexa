import FooterDestinationPage from "@/components/FooterDestinationPage";
import { siteConfig } from "@/config/SiteConfig";

export const metadata = {
  title: `Journal — ${siteConfig.name}`,
  description: "Practical learning, portfolio, and career advice from SkillVexa.",
};

export default function BlogPage() {
  return <FooterDestinationPage page="blog" />;
}

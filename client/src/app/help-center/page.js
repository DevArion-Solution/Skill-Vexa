import FooterDestinationPage from "@/components/FooterDestinationPage";
import { siteConfig } from "@/config/SiteConfig";

export const metadata = {
  title: `Help Center — ${siteConfig.name}`,
  description: "Find answers about SkillVexa courses, accounts, and learning tools.",
};

export default function HelpCenterPage() {
  return <FooterDestinationPage page="help-center" />;
}

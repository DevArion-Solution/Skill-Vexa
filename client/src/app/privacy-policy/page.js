import FooterDestinationPage from "@/components/FooterDestinationPage";
import { siteConfig } from "@/config/SiteConfig";

export const metadata = {
  title: `Privacy Policy — ${siteConfig.name}`,
  description: "How SkillVexa uses account, learning, and contact information to provide its services.",
};

export default function PrivacyPolicyPage() {
  return <FooterDestinationPage page="privacy-policy" />;
}

import FooterDestinationPage from "@/components/FooterDestinationPage";
import { siteConfig } from "@/config/SiteConfig";

export const metadata = {
  title: `Terms & Conditions — ${siteConfig.name}`,
  description: "Terms for using SkillVexa learning and community features.",
};

export default function TermsOfServicePage() {
  return <FooterDestinationPage page="terms-of-service" />;
}

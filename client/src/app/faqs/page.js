import FooterDestinationPage from "@/components/FooterDestinationPage";
import { siteConfig } from "@/config/SiteConfig";

export const metadata = {
  title: `FAQs — ${siteConfig.name}`,
  description: "Answers to common questions about learning with SkillVexa.",
};

export default function FAQsPage() {
  return <FooterDestinationPage page="faqs" />;
}

import FooterDestinationPage from "@/components/FooterDestinationPage";
import { siteConfig } from "@/config/SiteConfig";

export const metadata = {
  title: `About Us — ${siteConfig.name}`,
  description: "Learn about SkillVexa and our approach to practical, career-focused learning.",
};

export default function AboutUsPage() {
  return <FooterDestinationPage page="about-us" />;
}

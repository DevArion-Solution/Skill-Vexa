import FooterDestinationPage from "@/components/FooterDestinationPage";
import { siteConfig } from "@/config/SiteConfig";

export const metadata = {
  title: `Contact Us — ${siteConfig.name}`,
  description: "Contact SkillVexa for help with your account, courses, or learning experience.",
};

export default function ContactUsPage() {
  return <FooterDestinationPage page="contact-us" />;
}

import FooterDestinationPage from "@/components/FooterDestinationPage";
import { siteConfig } from "@/config/SiteConfig";

export const metadata = {
  title: `Certifications — ${siteConfig.name}`,
  description: "Build skills through courses and career paths, then review your credentials in your learner profile.",
};

export default function CertificationsPage() {
  return <FooterDestinationPage page="certifications" />;
}

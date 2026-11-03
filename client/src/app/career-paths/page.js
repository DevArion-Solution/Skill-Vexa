import FooterDestinationPage from "@/components/FooterDestinationPage";
import { siteConfig } from "@/config/SiteConfig";

export const metadata = {
  title: `Career Paths — ${siteConfig.name}`,
  description: "Explore structured SkillVexa career paths, skills, courses, and practical projects.",
};

export default function CareerPathsPage() {
  return <FooterDestinationPage page="career-paths" />;
}

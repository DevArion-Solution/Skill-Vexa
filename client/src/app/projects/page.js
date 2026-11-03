import FooterDestinationPage from "@/components/FooterDestinationPage";
import { siteConfig } from "@/config/SiteConfig";

export const metadata = {
  title: `Projects — ${siteConfig.name}`,
  description: "Explore practical project ideas to apply your SkillVexa learning.",
};

export default function ProjectsPage() {
  return <FooterDestinationPage page="projects" />;
}

import CoursePlayer from "@/components/dashboard/CoursePlayer";
import { siteConfig } from "@/config/SiteConfig";

export const metadata = { title: `Course — ${siteConfig.name}` };

export default async function Page({ params }) {
  const { slug } = await params;
  return <CoursePlayer courseId={slug} />;
}

import CourseDetailsLoader from "@/components/CourseDetailsLoader";
import FinalCTA from "@/components/FinalCTA";

export const metadata = { title: "Course — SkillVexa" };

export default async function CourseDetailsPage({ params }) {
  const { slug } = await params;

  return (
    <>
      <CourseDetailsLoader slug={slug} />
      <FinalCTA />
    </>
  );
}

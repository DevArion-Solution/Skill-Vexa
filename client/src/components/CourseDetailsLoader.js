"use client";

import CourseDetails from "@/components/CourseDetails";
import { useApiContent } from "@/lib/useApiContent";

export default function CourseDetailsLoader({ slug }) {
  const { items, loading, error } = useApiContent("public-course");
  const course = items.find((item) => item.id === slug || item.slug === slug);

  if (loading) {
    return <p role="status" className="mx-auto max-w-[1340px] px-4 py-20 text-center text-[#748190]">Loading course…</p>;
  }
  if (error || !course) {
    return <p role="alert" className="mx-auto max-w-[1340px] px-4 py-20 text-center text-red-700">{error || "This course is no longer available."}</p>;
  }
  return <CourseDetails course={course} />;
}

import Image from "next/image";
import Link from "next/link";

export default function CourseCard({ course, float = false }) {
  const lessons = course.lessons ?? (Array.isArray(course.curriculum)
    ? course.curriculum.reduce(
      (total, section) => total + (Array.isArray(section.items)
        ? section.items.filter((item) => item.type === "lesson").length
        : 0),
      0,
    )
    : null);
  const learners = typeof course.learners === "number"
    ? `${course.learners.toLocaleString()} learners`
    : course.learners;
  const hasRating = course.rating !== undefined && course.rating !== null && course.rating !== "";

  return (
    <Link href={course.href || `/courses/${course.id}`} className="block h-full">
    <article
      className={`group @container h-full flex flex-col bg-white rounded-[20px] shadow-[0_0_16px_rgba(0,0,0,0.12)] overflow-hidden p-3 transition-all duration-300 hover:-translate-y-2 hover:shadow-[0_20px_44px_rgba(15,23,42,0.12)] ${
        float ? "animate-float-y" : ""
      }`}
    >
      <div className="relative h-[220px] overflow-hidden rounded-2xl bg-[#F1F5F9] sm:h-[247px]">
        <Image
          src={course.image || "/images/logo.svg"}
          alt={course.title}
          fill
          unoptimized={course.image?.startsWith("/api/media/")}
          sizes="(max-width: 768px) 100vw, 409px"
          className="object-contain transition-transform duration-500"
        />
        {course.isNew === true ? <span className="absolute left-3 top-3 z-10 rounded-[5px] bg-[#2563EB] px-2 py-1.5 text-xs font-semibold uppercase leading-4 text-white">NEW</span> : null}
      </div>

      <div className="flex flex-col flex-1 pt-5 gap-4">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-display text-2xl leading-[30px] font-bold text-[#0F172A]">
              {course.title}
            </h3>
            {hasRating ? (
              <span className="shrink-0 inline-flex items-center gap-1 text-xl leading-[30px] font-semibold text-[#0F172A]">
                <Image src="/images/icons/star.svg" alt="" width={30} height={30} className="w-[30px] h-[30px]" />
                {course.rating}
              </span>
            ) : null}
          </div>
          <p className="text-base leading-6 text-[#636363]">
            {course.description}
          </p>
        </div>

        {learners || course.duration || lessons !== null ? (
          <div className="flex items-center justify-between gap-1 min-w-0 text-[clamp(10px,3.2cqi,14px)] leading-[21px] font-medium text-[#161616]">
            {learners ? <span className="inline-flex items-center gap-0.5 min-w-0"><Image src="/images/icons/avatars.png" alt="" width={49} height={27} className="h-[clamp(18px,6.6cqi,27px)] w-[clamp(32px,12cqi,49px)] shrink-0 object-contain" /><span className="whitespace-nowrap">{learners}</span></span> : null}
            {course.duration ? <span className="inline-flex items-center gap-1 shrink-0 @[380px]:gap-1.5"><Image src="/images/icons/clock.svg" alt="" width={24} height={24} className="w-[clamp(16px,5.8cqi,24px)] h-[clamp(16px,5.8cqi,24px)]" /><span className="whitespace-nowrap">{course.duration}</span></span> : null}
            {lessons !== null && lessons !== "" ? <span className="inline-flex items-center gap-1 shrink-0 @[380px]:gap-1.5"><Image src="/images/icons/lessons.svg" alt="" width={24} height={24} className="w-[clamp(16px,5.8cqi,24px)] h-[clamp(16px,5.8cqi,24px)]" /><span className="whitespace-nowrap">{typeof lessons === "number" ? `${lessons} ${lessons === 1 ? "lesson" : "lessons"}` : lessons}</span></span> : null}
          </div>
        ) : null}

        <span
          className="mt-auto inline-flex items-center justify-center w-full rounded-full bg-[#2563EB] group-hover:bg-[#1d4ed8] text-white text-base leading-6 font-medium h-12 transition-all duration-300 group-hover:-translate-y-[1px]"
        >
          Enroll Now
        </span>
      </div>
    </article>
    </Link>
  );
}
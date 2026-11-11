"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import Reveal from "@/components/Reveal";
import CourseVideoPlayer from "@/components/CourseVideoPlayer";

function VideoPreview({ src, alt, isVideo = false, disableDownload = false, className = "" }) {
  return (
    <div className={`relative overflow-hidden rounded-2xl ${className}`}>
      {isVideo ? (
        <CourseVideoPlayer src={src} disableDownload={disableDownload} className="h-full w-full" />
      ) : (
        <>
          <Image
            src={src}
            alt={alt}
            fill
            unoptimized
            sizes="474px"
            className="object-cover"
          />
          <div className="absolute inset-0 bg-black/10" />
          <span className="absolute left-1/2 top-1/2 flex h-[72px] w-[72px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 backdrop-blur-[2px] transition-transform duration-300 hover:scale-105">
            <Image
              src="/images/course-details/play.svg"
              alt=""
              width={72}
              height={72}
              className="h-[72px] w-[72px]"
            />
          </span>
        </>
      )}
    </div>
  );
}

export default function CourseDetails({ course: initialCourse }) {
  const course = initialCourse;
  const [expanded, setExpanded] = useState(false);
  const [openSection, setOpenSection] = useState(0);
  const [activeNav, setActiveNav] = useState("overview");
  const howTabs = Array.isArray(course.howItWorks?.tabs) ? course.howItWorks.tabs : [];
  const [howTab, setHowTab] = useState(howTabs[0]?.id || "");

  const uploadedVideo = course.materials?.find((material) =>
    material.mimeType?.startsWith("video/") || material.resourceType === "video",
  );
  const curriculum = Array.isArray(course.curriculum)
    ? course.curriculum.map((section) => ({
      ...section,
      lessons: (Array.isArray(section.items) ? section.items : [])
        .map((item) => ({ ...item, icon: item.type === "exercise" ? "pin" : "play" })),
    }))
    : [];
  const curriculumItems = curriculum.flatMap((section) => section.lessons || []);
  const derivedLessons = curriculumItems.filter((item) => item.type === "lesson").length;
  const curriculumStats = {
    lessons: course.lessons ?? derivedLessons,
    exercises: curriculumItems.filter((item) => item.type === "exercise").length,
    exams: curriculumItems.filter((item) => item.type === "exam" || item.type === "practice").length,
  };
  const howContent = howTabs.find((tab) => tab.id === howTab) || howTabs[0];
  const instructorNames = Array.isArray(course.instructors)
    ? course.instructors
    : typeof course.instructors === "string" && course.instructors
      ? course.instructors.split(/\s*,\s*|\s+and\s+/).filter(Boolean)
      : [];
  const instructor = course.instructor && typeof course.instructor === "object" ? course.instructor : null;
  const languages = Array.isArray(course.languages)
    ? course.languages.join(", ")
    : typeof course.languages === "string" ? course.languages : "";
  const overviewParagraphs = Array.isArray(course.overviewParagraphs)
    ? course.overviewParagraphs.filter((paragraph) => typeof paragraph === "string" && paragraph.trim())
    : course.description ? [course.description] : [];
  const topics = Array.isArray(course.topics) ? course.topics : course.topic ? [course.topic] : [];
  const tags = Array.isArray(course.tags) ? course.tags : course.badge?.label ? [course.badge.label] : [];
  const reviewCount = course.reviewCount ?? (typeof course.reviews !== "object" ? course.reviews : "");
  const studentReviews = Array.isArray(course.studentReviews) ? course.studentReviews : [];
  const certificates = course.certificates && typeof course.certificates === "object" ? course.certificates : {};
  const enrolledCount = typeof course.enrolled === "string" && course.enrolled.trim()
    ? course.enrolled
    : typeof course.learners === "number"
      ? `${course.learners.toLocaleString()} learners enrolled`
      : typeof course.learners === "string" && course.learners.trim()
        ? `${course.learners.trim()} learners enrolled`
        : "";
  const hasRating = course.rating !== undefined && course.rating !== null && course.rating !== "";
  const hasReviewCount = reviewCount !== undefined && reviewCount !== null && reviewCount !== "";
  const accreditation = typeof course.accreditation === "string"
    ? course.accreditation
    : course.accreditation?.name || course.certificateDetails || "";
  const detailTabs = [
    { id: "overview", label: "Courses Overview" },
    ...(certificates.heading || certificates.paragraphs?.length || accreditation ? [{ id: "certificate", label: "Certificate" }] : []),
    ...(howTabs.length ? [{ id: "how-it-works", label: "How it Works" }] : []),
    ...(studentReviews.length ? [{ id: "reviews", label: "Reviews" }] : []),
  ];

  function displayCount(value, label) {
    if (value === "" || value === null || value === undefined) return "";
    return typeof value === "number" ? `${value} ${label}` : String(value);
  }

  function scrollTo(id) {
    setActiveNav(id);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="bg-white">
      <section className="px-4 sm:px-6 lg:px-[50px] pt-8 sm:pt-10">
        <div className="mx-auto max-w-[1340px]">
          <Reveal>
            <nav className="flex items-center gap-2 text-base leading-6 font-medium">
              <Link href="/courses" className="text-[#0F172A] hover:text-[#2563EB] transition-colors">
                Courses
              </Link>
              <Image
                src="/images/course-details/chevron-right.svg"
                alt=""
                width={24}
                height={24}
                className="h-6 w-6"
              />
              <span className="text-[#757575]">{course.title}</span>
            </nav>
          </Reveal>

          <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_567px] lg:gap-10">
            <div>
              <Reveal>
                <div className="flex flex-wrap gap-3">
                  {tags.map((tag, index) => {
                    const tagLabel = typeof tag === "string" ? tag : tag.label;
                    if (!tagLabel) return null;
                    return (
                    <span
                      key={`${tagLabel}-${index}`}
                      className={`inline-flex h-[37px] items-center rounded-full px-6 text-sm leading-[21px] font-medium ${
                        tag?.tone === "blue" || course.badge?.label === tagLabel
                          ? "bg-[#ECF5FF] text-[#2563EB]"
                          : "bg-[#F5F5F5] text-[#161616]"
                      }`}
                    >
                      {tagLabel.toUpperCase()}
                    </span>
                    );
                  })}
                </div>

                <h1 className="mt-3 max-w-[530px] font-display text-[32px] font-semibold leading-[1.25] text-[#0F172A] sm:text-4xl lg:text-[48px] lg:leading-[60px]">
                  {course.headline || course.title}
                </h1>
                <p className="mt-3 max-w-[530px] text-base leading-6 text-[#636363]">
                  {course.heroDescription || course.description}
                </p>
                {instructorNames.length ? (
                  <p className="mt-4 text-base leading-6 font-medium text-[#161616]">
                    with{" "}
                    {instructorNames.map((name, index) => (
                      <span key={name}>
                        <span className="font-semibold text-[#2563EB]">{name}</span>
                        {index < instructorNames.length - 1 ? (index === instructorNames.length - 2 ? " and " : ", ") : ""}
                      </span>
                    ))}
                  </p>
                ) : null}
              </Reveal>

              <Reveal>
                <div className="mt-6 flex flex-col gap-6">
                  <Link
                    href="/get-started"
                    className="inline-flex h-12 w-fit items-center gap-1.5 rounded-full bg-[#2563EB] px-8 text-base leading-6 font-medium text-white transition-all duration-300 hover:-translate-y-[1px] hover:bg-[#1d4ed8]"
                  >
                    Start Learning Free
                    <Image
                      src="/images/course-details/cta-arrow.svg"
                      alt=""
                      width={18}
                      height={18}
                      className="h-[18px] w-[18px]"
                    />
                  </Link>
                  {hasRating || hasReviewCount ? (
                    <div className="flex flex-wrap items-center gap-3">
                      {hasRating ? (
                        <>
                          <span className="text-[28px] font-semibold leading-[42px] text-[#0F172A]">{course.rating}</span>
                          <Image src="/images/course-details/stars-row.svg" alt="" width={152} height={28} className="h-7 w-[152px]" />
                        </>
                      ) : null}
                      {hasReviewCount ? <span className="text-base leading-6 font-medium text-[#0F172A]">{reviewCount} reviews</span> : null}
                    </div>
                  ) : null}
                </div>
              </Reveal>
            </div>

            <Reveal>
              <div className="relative h-[240px] overflow-hidden rounded-3xl bg-[#F1F5F9] sm:h-[320px] lg:h-[397px]">
                {course.image ? (
                  <Image src={course.image} alt={course.title} fill unoptimized={course.image.startsWith("/api/media/")} sizes="567px" className="object-contain" priority />
                ) : null}
              </div>
            </Reveal>
          </div>

          {enrolledCount || languages ? <Reveal>
            <div className="mt-6 flex flex-col gap-3 text-base leading-6 font-medium text-[#0F172A] sm:flex-row sm:gap-8">
              {enrolledCount ? <span className="inline-flex items-center gap-2"><Image src="/images/course-details/icon-students.svg" alt="" width={24} height={24} className="h-6 w-6" />{enrolledCount}</span> : null}
              {languages ? <span className="inline-flex items-center gap-2"><Image src="/images/course-details/icon-globe.svg" alt="" width={24} height={24} className="h-6 w-6" />{languages}</span> : null}
            </div>
          </Reveal> : null}

          {course.difficulty || course.duration || course.cpeCredits !== undefined || accreditation ? <div className="mt-10 border-t border-[#E5E5E5] pt-8">
            <Reveal>
              <div className="grid grid-cols-2 gap-8 lg:grid-cols-4 lg:justify-items-stretch">
                {[
                  {
                    icon: "/images/course-details/stat-level.svg",
                    label: "Skill level:",
                    value: course.difficulty,
                  },
                  {
                    icon: "/images/course-details/stat-duration.svg",
                    label: "Duration:",
                    value: course.duration,
                  },
                  {
                    icon: "/images/course-details/stat-cpe.svg",
                    label: "CPE Credits:",
                    value: course.cpeCredits,
                  },
                  {
                    icon: "/images/course-details/stat-cert.svg",
                    label: "Accreditation:",
                    value: accreditation,
                  },
                ].filter((stat) => stat.value !== undefined && stat.value !== null && stat.value !== "").map((stat) => (
                  <div key={stat.label} className="flex flex-col items-center gap-3 text-center">
                    <Image src={stat.icon} alt="" width={48} height={48} className="h-12 w-12" />
                    <div>
                      <p className="text-base leading-6 font-medium text-[#161616]">{stat.label}</p>
                      <p className="text-lg leading-[27px] font-semibold text-[#2563EB]">
                        {stat.value}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </Reveal>
          </div> : null}

          <div className="mt-12 grid gap-6 xl:grid-cols-[567px_minmax(0,1fr)]">
            <Reveal>
              <div className="rounded-2xl bg-white p-6 shadow-[0_0_12px_rgba(0,0,0,0.16)]">
                <h2 className="font-display text-[32px] font-semibold leading-[50px] text-[#0F172A] lg:text-[40px]">
                  What You&apos;ll Learn
                </h2>
                <ul className="mt-8 flex flex-col gap-4">
                  {(Array.isArray(course.learnItems) ? course.learnItems : []).map((item) => (
                    <li key={item} className="flex items-start gap-4">
                      <Image
                        src="/images/course-details/check.svg"
                        alt=""
                        width={24}
                        height={24}
                        className="mt-0.5 h-6 w-6 shrink-0"
                      />
                      <p className="text-lg leading-[27px] text-[#636363]">{item}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>

            <div className="flex flex-col gap-6">
              <Reveal>
                <div className="rounded-xl bg-white p-6 shadow-[0_0_12px_rgba(0,0,0,0.16)]">
                  <h2 className="font-display text-[32px] font-semibold leading-[50px] text-[#0F172A] lg:text-[40px]">
                    Topics
                  </h2>
                  <div className="mt-4 flex flex-wrap gap-4">
                    {topics.map((topic, index) => (
                      <span
                        key={`${topic}-${index}`}
                        className="inline-flex h-[45px] items-center rounded-full bg-[#ECF5FF] px-6 text-sm leading-[21px] font-medium text-[#2563EB]"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                </div>
              </Reveal>

              {instructor ? <Reveal>
                <div className="rounded-xl bg-white p-6 shadow-[0_0_12px_rgba(0,0,0,0.16)]">
                  <h2 className="font-display text-[32px] font-semibold leading-[50px] text-[#0F172A] lg:text-[40px]">
                    Your instructor
                  </h2>
                  <div className="mt-4 flex flex-col gap-6 sm:flex-row sm:items-center">
                    <div className="relative h-[168px] w-[170px] shrink-0 overflow-hidden rounded-xl">
                      {instructor.image ? <Image src={instructor.image} alt={instructor.name || "Course instructor"} fill unoptimized sizes="170px" className="object-cover" /> : null}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-4">
                      <div>
                        <div className="flex items-center gap-3">
                          <h3 className="text-2xl leading-9 font-medium text-[#161616]">
                            {instructor.name}
                          </h3>
                          {instructor.linkedin ? <Link href={instructor.linkedin} aria-label="LinkedIn">
                            <Image
                              src="/images/course-details/linkedin.svg"
                              alt=""
                              width={32}
                              height={32}
                              className="h-8 w-8"
                            />
                          </Link> : null}
                        </div>
                        <p className="mt-2 text-base leading-6 text-[#636363]">
                          {instructor.role}
                        </p>
                      </div>
                      {instructor.firstName ? <Link
                        href="/contact-us"
                        className="inline-flex h-12 w-fit items-center gap-1.5 rounded-full bg-[#F59E0B] px-8 text-base leading-6 font-medium text-[#161616] transition-all duration-300 hover:-translate-y-[1px] hover:bg-[#d97706]"
                      >
                        <Image
                          src="/images/course-details/message.svg"
                          alt=""
                          width={24}
                          height={24}
                          className="h-6 w-6"
                        />
                        Ask {instructor.firstName} a Question
                      </Link>
                      : null}
                    </div>
                  </div>
                </div>
              </Reveal> : null}
            </div>
          </div>
        </div>
      </section>

      <section className="px-4 sm:px-6 lg:px-[50px] pt-12">
        <div className="mx-auto max-w-[1340px]">
          <div className="min-w-0 max-w-full overflow-x-auto overscroll-x-contain border-b border-[#E5E5E5] scrollbar-none">
            <div className="flex w-max min-w-full gap-6 lg:w-full lg:justify-start lg:gap-x-[200px]">
            {detailTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => scrollTo(tab.id)}
                className={`shrink-0 pb-3 text-2xl leading-9 transition-colors ${
                  activeNav === tab.id
                    ? "border-b-2 border-[#0F172A] font-medium text-[#0F172A]"
                    : "text-[#636363] hover:text-[#0F172A]"
                }`}
              >
                {tab.label}
              </button>
            ))}
            </div>
          </div>

          <div id="overview" className="scroll-mt-28 pt-10">
            <Reveal>
              <h2 className="font-display text-[32px] font-semibold leading-[60px] text-[#0F172A] lg:text-[48px]">
                Course Overview
              </h2>
              <h3 className="mt-4 text-[28px] leading-[42px] font-medium text-[#0F172A]">
                Description:
              </h3>
              {course.cpeCredits || course.fieldOfStudy || course.deliveryMethod ? (
                <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px] leading-[23px] text-[#636363]">
                  {course.cpeCredits ? <span>CPE Credits: {course.cpeCredits}</span> : null}
                  {course.fieldOfStudy ? <span className="inline-flex items-center gap-3"><span className="h-[7px] w-[7px] rounded-full bg-[#D9D9D9]" />Field of Study: {course.fieldOfStudy}</span> : null}
                  {course.deliveryMethod ? <span className="inline-flex items-center gap-3"><span className="h-[7px] w-[7px] rounded-full bg-[#D9D9D9]" />Delivery Method: {course.deliveryMethod}</span> : null}
                </div>
              ) : null}
              {overviewParagraphs.length ? (
                <div className="mt-6 max-w-[841px] space-y-4 text-lg leading-[27px] text-[#636363]">
                  {overviewParagraphs.map((paragraph, index) => (
                    (expanded || index === 0) ? <p key={`${index}-${paragraph}`}>{paragraph}</p> : null
                  ))}
                  {overviewParagraphs.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => setExpanded(!expanded)}
                      className="font-[family-name:var(--font-inter)] text-xl leading-6 font-semibold text-[#2563EB] transition-colors hover:text-[#1d4ed8]"
                    >
                      {expanded ? "See Less" : "See More"}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </Reveal>

            {curriculum.length ? <div className="mt-10 grid items-start gap-6 xl:grid-cols-[minmax(0,841px)_474px]">
              <Reveal>
                <div className="rounded-xl bg-[#F8FAFC] px-4 py-6 shadow-[0_0_12px_rgba(0,0,0,0.12)] sm:px-8 sm:py-6">
                  <div className="flex flex-wrap gap-x-10 gap-y-2 text-2xl leading-9 font-medium text-[#161616]">
                    {displayCount(curriculumStats.lessons, "lessons") ? <span>{displayCount(curriculumStats.lessons, "lessons")}</span> : null}
                    {curriculumStats.exercises ? <span>{displayCount(curriculumStats.exercises, "exercises")}</span> : null}
                    {curriculumStats.exams ? <span>{displayCount(curriculumStats.exams, "exams")}</span> : null}
                  </div>
                  <div className="mt-4 h-px bg-[#EFEFEF]" />

                  {curriculum.map((section, index) => {
                    const isOpen = openSection === index;
                    return (
                      <div key={section.title} className={index === 0 ? "mt-6" : "mt-5"}>
                        <button
                          type="button"
                          onClick={() => setOpenSection(isOpen ? -1 : index)}
                          className="flex w-full items-center gap-4 text-left"
                        >
                          <span className="text-[28px] leading-[42px] font-medium text-[#161616]">
                            {index + 1}.
                          </span>
                          <span className="flex-1 text-xl leading-[42px] font-medium text-[#0F172A] sm:text-[28px]">
                            {section.title}
                          </span>
                          <Image
                            src="/images/icons/chevron-down-dark.svg"
                            alt=""
                            width={32}
                            height={32}
                            className={`h-8 w-8 shrink-0 transition-transform duration-300 ${
                              isOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                        <div
                          className={`grid transition-all duration-300 ${
                            isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                          }`}
                        >
                          <div className="overflow-hidden">
                            {section.lessons?.length ? (
                              <>
                                {course.curriculumIntro ? <p className="mt-4 text-lg leading-[27px] text-[#636363]">{course.curriculumIntro}</p> : null}
                                <div className="mt-6 h-px bg-[#EFEFEF]" />
                                <ul className="mt-6 space-y-[24px]">
                                  {section.lessons.map((lesson) => (
                                    <li
                                      key={lesson.id || lesson.title}
                                      className="flex items-center justify-between gap-4"
                                    >
                                      <span className="inline-flex items-center gap-3 text-xl leading-[30px] font-medium text-[#161616]">
                                        {lesson.title}
                                        <Image
                                          src={
                                            lesson.icon === "pin"
                                              ? "/images/course-details/pin.svg"
                                              : "/images/course-details/lesson-play.svg"
                                          }
                                          alt=""
                                          width={25}
                                          height={25}
                                          className="h-[25px] w-[25px]"
                                        />
                                      </span>
                                      {lesson.access ? <span className="text-lg leading-[27px] font-medium text-[#2563EB]">{lesson.access}</span> : null}
                                    </li>
                                  ))}
                                </ul>
                                <div className="mt-6 h-px bg-[#EFEFEF]" />
                              </>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Reveal>

              {uploadedVideo || course.previewImage ? <Reveal>
                <VideoPreview
                  src={uploadedVideo?.url || course.previewImage}
                  alt={`${course.title} preview`}
                  isVideo={Boolean(uploadedVideo)}
                  disableDownload={uploadedVideo?.downloadDisabled === true}
                  className="h-[220px] sm:h-[293px]"
                />
              </Reveal> : null}
            </div> : null}
          </div>

          {detailTabs.some((tab) => tab.id === "certificate") ? <div id="certificate" className="scroll-mt-28 mt-16">
            <Reveal>
              <h2 className="text-center font-display text-[32px] font-semibold leading-[60px] text-[#0F172A] lg:text-[48px]">
                {certificates.heading || "Accredited Certificates"}
              </h2>
            </Reveal>
            <div className="mt-10 grid items-center gap-10 lg:grid-cols-[540px_minmax(0,1fr)]">
              <Reveal>
                <div className="flex flex-col gap-6">
                  {(Array.isArray(certificates.paragraphs) ? certificates.paragraphs : []).map((text) => (
                    <p key={text} className="text-xl leading-9 text-[#636363] sm:text-2xl sm:leading-9">
                      {text}
                    </p>
                  ))}
                  <Link
                    href="/courses"
                    className="inline-flex h-14 w-fit items-center gap-2 rounded-full bg-[#F59E0B] px-8 text-base leading-6 font-semibold text-[#161616] transition-all duration-300 hover:-translate-y-[1px] hover:bg-[#d97706]"
                  >
                    Explore Courses
                    <Image
                      src="/images/icons/arrow-tr.svg"
                      alt=""
                      width={20}
                      height={20}
                      className="h-5 w-5"
                    />
                  </Link>
                </div>
              </Reveal>
              <Reveal>
                <div className="relative mx-auto h-[360px] w-full max-w-[680px] sm:h-[430px]">
                  {certificates.images?.[0] ? <Image src={certificates.images[0]} alt="Course certificate" width={498} height={354} unoptimized className="absolute left-0 top-6 w-[72%] max-w-[498px] rounded-3xl shadow-[0_4px_19px_rgba(0,0,0,0.25)]" /> : null}
                  {certificates.images?.[1] ? <Image src={certificates.images[1]} alt="Certificate preview" width={255} height={488} unoptimized className="absolute right-0 top-0 w-[38%] max-w-[255px]" /> : null}
                </div>
              </Reveal>
            </div>
          </div> : null}

          {howTabs.length ? <div id="how-it-works" className="scroll-mt-28 mt-16">
            <Reveal>
              <h2 className="text-center font-display text-[32px] font-semibold leading-[60px] text-[#0F172A] lg:text-[48px]">
                {course.howItWorks.heading || "How It Works"}
              </h2>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
                {howTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setHowTab(tab.id)}
                    className={`h-[62px] rounded-full px-8 text-xl leading-[30px] font-semibold transition-all duration-300 ${
                      howTab === tab.id
                        ? "bg-[#0F172A] text-white"
                        : "text-[#636363] hover:text-[#0F172A]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </Reveal>

            <div className="mt-10 grid items-center gap-10 lg:grid-cols-[540px_minmax(0,1fr)]">
              <Reveal>
                <div className="max-w-[540px]">
                  <h3 className="font-display text-[32px] font-semibold leading-[50px] text-[#0F172A] lg:text-[40px]">
                    {howContent.title}
                  </h3>
                  <p className="mt-3 text-[20px] leading-[33px] text-[#636363] sm:text-[22px]">
                    {howContent.body}
                  </p>
                  <Link
                    href="/courses"
                    className="mt-6 inline-flex items-center gap-3 text-xl leading-[30px] font-semibold text-[#2563EB] transition-colors hover:text-[#1d4ed8]"
                  >
                    Explore Courses
                    <Image
                      src="/images/icons/arrow-tr.svg"
                      alt=""
                      width={20}
                      height={20}
                      className="h-5 w-5"
                    />
                  </Link>
                </div>
              </Reveal>
              {howContent.image ? <Reveal>
                <VideoPreview
                  src={howContent.image}
                  alt={howContent.title}
                  className="h-[220px] sm:h-[293px] max-w-[474px] ml-auto"
                />
              </Reveal> : null}
            </div>
          </div> : null}
        </div>
      </section>

      {studentReviews.length ? (
        <section id="reviews" className="scroll-mt-28 px-4 sm:px-6 lg:px-[50px] py-[50px]">
          <div className="mx-auto max-w-[1340px]">
            <Reveal>
              <h2 className="text-center font-display text-[32px] font-semibold leading-[60px] text-[#0F172A] lg:text-[48px]">
                Student Reviews
              </h2>
            </Reveal>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {studentReviews.map((review, index) => (
                <Reveal key={review.id || `${review.name}-${index}`}>
                  <article className="h-full rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-[0_0_16px_rgba(0,0,0,0.08)]">
                    <div className="flex items-center gap-4">
                      {review.image ? (
                        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full bg-[#F1F5F9]">
                          <Image src={review.image} alt={review.name || "Course learner"} fill unoptimized sizes="56px" className="object-cover" />
                        </div>
                      ) : null}
                      <div>
                        <h3 className="font-semibold text-[#0F172A]">{review.name}</h3>
                        {review.role ? <p className="text-sm text-[#636363]">{review.role}</p> : null}
                      </div>
                      {review.rating ? <span className="ml-auto shrink-0 text-sm font-semibold text-[#0F172A]">{review.rating}/5</span> : null}
                    </div>
                    {review.body ? <p className="mt-4 text-base leading-6 text-[#636363]">{review.body}</p> : null}
                  </article>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}

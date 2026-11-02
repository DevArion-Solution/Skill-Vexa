"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { FiArrowUpRight } from "react-icons/fi";
import { allSections, configs, itemsFor, matchesQuery, resourceTypes } from "@/config/StudyKitPresentation";
import { useApiContent } from "@/lib/useApiContent";

function ResourceCard({ item, config }) {
  return (
    <article className="group flex h-full min-w-0 flex-col gap-5 rounded-[20px] bg-white px-3 pb-5 pt-3 shadow-[0_0_8px_rgba(0,0,0,0.12)] transition-shadow duration-300 hover:shadow-[0_12px_28px_rgba(15,23,42,0.16)]">
      <div className="relative h-[220px] w-full shrink-0 overflow-hidden rounded-[16px] bg-[#EAF0FA] sm:h-[247px]">
        <Image src={item.image} alt="" fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 410px" className="object-cover transition-transform duration-500 group-hover:scale-[1.025]" />
      </div>
      <div className="flex flex-col items-start gap-2">
        <span className="rounded-[32px] bg-[#E6EEFF] px-6 py-2.5 text-[14px] font-medium uppercase leading-6 text-[#2563EB] sm:text-[16px]">{config.tag}</span>
        <span className="rounded-[32px] bg-[#E6EEFF] px-6 py-2.5 text-[14px] font-medium uppercase leading-6 text-[#2563EB] sm:text-[16px]">{item.topic}</span>
      </div>
      <div className="flex flex-1 flex-col gap-5">
        <div className="flex flex-col gap-3">
          <h2 className="font-display text-[22px] font-bold leading-[30px] text-[#0F172A] sm:text-[24px]">{item.title}</h2>
          <p className="line-clamp-4 h-[98px] text-[15px] leading-6 text-[#636363] sm:text-[16px]">{item.description}</p>
        </div>
        <span className="mt-auto inline-flex self-start items-center gap-2 text-[16px] font-semibold leading-6 text-[#2563EB] transition-colors hover:text-[#1D4ED8]">
          Learn More <Image src="/images/icons/arrow-tr.svg" alt="" width={20} height={20} className="h-5 w-5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </span>
      </div>
    </article>
  );
}

function StudyKitHero({ config, query, onQueryChange }) {
  return (
    <section className="bg-[#0F172A] text-white">
      <div className="mx-auto max-w-[1440px] px-4 pb-[50px] pt-[140px] text-center sm:px-8 lg:px-[50px] lg:pt-[150px]">
        <div className="mx-auto flex max-w-[550px] flex-col items-center gap-3 sm:inline-flex sm:min-h-[180px] sm:max-w-none sm:min-w-[550px]">
          <h1 className="font-display text-[34px] font-semibold leading-tight text-white sm:whitespace-nowrap sm:text-[48px] sm:leading-[60px]">{config.title}</h1>
          <p className="text-[16px] leading-[27px] text-white sm:w-0 sm:min-w-full sm:text-[18px]">At 365 Data Science, we support you in pursuing your goals and finding a career that fits your needs. Understand the plethora of data and AI jobs and what it takes to succeed in today&apos;s job market.</p>
        </div>
        <form onSubmit={(event) => event.preventDefault()} role="search" className="mx-auto mt-6 flex h-[60px] w-full max-w-[593px] items-center gap-3 rounded-[50px] bg-white py-1.5 pl-6 pr-1.5 text-left sm:pl-8">
          <input type="search" value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder={config.search} aria-label={config.search} className="min-w-0 flex-1 bg-transparent text-[16px] text-[#0F172A] outline-none placeholder:text-[#9BA1AA] sm:text-[18px]" />
          <button type="submit" className="h-12 shrink-0 rounded-[48px] bg-[#2563EB] px-6 text-[16px] font-medium text-white transition-colors hover:bg-[#1D4ED8] sm:px-8">Search</button>
        </form>
        <nav aria-label="Study kit resources" className="mx-auto mt-[50px] flex max-w-[1145px] gap-8 overflow-x-auto scrollbar-none lg:justify-between lg:gap-4">
          {resourceTypes.map(({ name, href, icon }) => {
            const active = config.selected === name;
            return (
              <Link key={name} href={href} aria-current={active ? "page" : undefined} className={`group flex shrink-0 flex-col items-center gap-3 text-center transition-colors ${active ? "text-[#F59E0B]" : "text-white hover:text-[#F59E0B]"}`}>
                <span className={`grid h-[72px] w-[72px] place-items-center rounded-full transition-colors sm:h-[86px] sm:w-[86px] ${active ? "bg-[#F59E0B]" : "bg-[#1C263D] group-hover:bg-[#26334F]"}`}>
                  <Image src={icon} alt="" width={40} height={40} className="h-8 w-8 sm:h-10 sm:w-10" />
                </span>
                <span className="whitespace-nowrap text-[16px] leading-6 sm:text-[22px] sm:leading-[33px]">{name}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </section>
  );
}

function SkillCta() {
  return (
    <section className="flex flex-col items-center gap-8 rounded-[24px] bg-gradient-to-b from-[#D5E2FF] to-[#FFE6BD] px-6 py-14 text-center sm:px-10 lg:pb-[50px] lg:pt-20">
      <div className="flex flex-col items-center gap-3 text-[#0F172A]">
        <h2 className="max-w-[682px] font-display text-[40px] font-semibold leading-[1.25] sm:text-[52px] lg:text-[64px]">Your Next <span className="font-bold text-[#2563EB]">Skill Starts</span> Here</h2>
        <p className="max-w-[575px] text-[16px]">Build real-world skills, follow personalized career paths, and prepare for the opportunities of tomorrow all in one place.</p>
      </div>
      <div className="flex flex-col items-center gap-3 sm:flex-row">
        <Link href="/get-started" className="inline-flex items-center justify-center gap-2 rounded-[48px] bg-[#2563EB] px-6 py-4 text-[16px] font-semibold text-white transition-colors hover:bg-[#1D4ED8]">Start Learning Free <FiArrowUpRight size={20} /></Link>
        <Link href="/career-paths" className="inline-flex items-center justify-center gap-2 rounded-[48px] bg-[#F59E0B] px-6 py-4 text-[16px] font-semibold text-[#161616] transition-colors hover:bg-[#E99508]">Explore Career Paths <FiArrowUpRight size={20} /></Link>
      </div>
    </section>
  );
}

function ResourcesCenter({ config, resources }) {
  const [query, setQuery] = useState("");
  const sections = useMemo(() => allSections.map((section) => ({ ...section, items: itemsFor(section.kind, resources).filter((item) => matchesQuery(item, query)).slice(0, 3) })).filter((section) => section.items.length), [query, resources]);

  return (
    <main className="study-kit-page">
      <StudyKitHero config={config} query={query} onQueryChange={setQuery} />
      <section className="bg-white px-4 pb-16 pt-12 sm:px-8 lg:px-[50px] lg:pt-[106px]">
        <div className="mx-auto flex max-w-[1340px] flex-col gap-16 lg:gap-20">
          {sections.length ? sections.map((section) => (
            <section key={section.kind} aria-labelledby={`${section.kind}-heading`}>
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <h2 id={`${section.kind}-heading`} className="font-display text-[34px] font-semibold leading-tight text-[#0F172A] sm:text-[48px] sm:leading-[60px]">{section.heading}</h2>
                <Link href={section.href} className="group inline-flex items-center gap-2 text-[16px] font-semibold leading-[27px] text-[#2563EB] transition-colors hover:text-[#1D4ED8] sm:text-[18px]">
                  {section.link}
                  <Image src="/images/icons/arrow-tr.svg" alt="" width={20} height={20} className="h-5 w-5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </Link>
              </div>
              <p className="mt-3 text-[17px] text-[#0F172A] sm:text-[20px] lg:text-[22px] lg:leading-[33px]">{section.description}</p>
              <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:mt-[50px] lg:grid-cols-3">
                {section.items.map((item) => <ResourceCard key={item.id} item={item} config={configs[section.kind]} />)}
              </div>
            </section>
          )) : (
            <p className="rounded-2xl bg-[#F6F8FB] px-6 py-12 text-center text-[#636363]">No resources match your search. Try another keyword or topic.</p>
          )}
          <SkillCta />
        </div>
      </section>
    </main>
  );
}

export default function StudyKitResourceExperience({ kind }) {
  const config = configs[kind];
  const content = useApiContent("study-resource");
  const resources = content.items;
  if (!config) return null;
  if (kind === "all") return <ResourcesCenter config={config} resources={resources} />;
  return <ResourceList kind={kind} config={config} resources={resources} />;
}

function ResourceList({ kind, config, resources }) {
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const items = useMemo(() => itemsFor(kind, resources), [kind, resources]);
  const visibleItems = useMemo(() => items.filter((item) => (filter === "All" || item.topic === filter) && matchesQuery(item, query)), [filter, items, query]);

  return (
    <main className="study-kit-page">
      <StudyKitHero config={config} query={query} onQueryChange={setQuery} />
      <section className="bg-white px-4 pb-16 pt-12 sm:px-8 lg:px-[50px] lg:pt-20">
        <div className="mx-auto max-w-[1340px]">
          {config.filters.length > 0 && <div className="mb-10 flex items-center gap-8 overflow-x-auto scrollbar-none sm:justify-center lg:mb-[50px] lg:gap-20" role="group" aria-label={`Filter ${config.selected} by topic`}>
            {config.filters.map((item) => (
              <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)} className={`shrink-0 whitespace-nowrap text-[17px] font-semibold leading-[30px] transition-colors sm:text-[20px] ${filter === item ? "rounded-[45px] bg-[#0F172A] px-10 py-4 text-white" : "py-4 text-[#636363] hover:text-[#2563EB]"}`}>
                {item}
              </button>
            ))}
          </div>}
          <p className="text-[17px] text-[#0F172A] sm:text-[20px] lg:min-h-[99px] lg:text-[22px] lg:leading-[33px]">{config.intro}</p>
          {visibleItems.length ? (
            <div className={`mt-10 grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:mt-[50px] lg:grid-cols-3 ${config.rowGap ?? "lg:gap-y-[50px]"}`}>
              {visibleItems.map((item) => <ResourceCard key={item.id} item={item} config={config} />)}
            </div>
          ) : (
            <p className="mt-14 rounded-2xl bg-[#F6F8FB] px-6 py-12 text-center text-[#636363]">No resources match your search. Try another keyword or topic.</p>
          )}
          <div className="mt-16 lg:mt-20">
            <SkillCta />
          </div>
        </div>
      </section>
    </main>
  );
}

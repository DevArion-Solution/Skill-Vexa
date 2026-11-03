"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { FiArrowRight, FiArrowUpRight, FiAward, FiBookOpen, FiBriefcase, FiCheckCircle, FiClock, FiHelpCircle, FiMail, FiMessageCircle, FiShield, FiUsers } from "react-icons/fi";
import { useApiContent } from "@/lib/useApiContent";
import { siteContactEmails, siteContactPhones } from "@/lib/siteContact";
import { apiRequest } from "@/lib/api";
import useCurrentUser from "@/lib/useCurrentUser";
import { useSiteConfig } from "@/providers/SiteConfigProvider";

const pageContent = {
  "career-paths": {
    eyebrow: "CAREER-FOCUSED LEARNING",
    title: "Choose your next",
    accent: "career path.",
    description: "Explore structured paths built around real roles, the skills they require, and practical ways to keep progressing.",
  },
  projects: {
    eyebrow: "LEARN BY BUILDING",
    title: "Practice with",
    accent: "real projects.",
    description: "Explore hands-on project ideas that help you apply new skills, solve practical problems, and build a portfolio.",
  },
  blog: {
    eyebrow: "THE SKILLVEXA JOURNAL",
    title: "Ideas for your next",
    accent: "career move.",
    description: "Practical learning advice, project inspiration, and career guidance for building skills that translate into real work.",
  },
  certifications: {
    eyebrow: "SHOW WHAT YOU CAN DO",
    title: "Turn learning into",
    accent: "credentials.",
    description: "Build job-ready skills through guided career paths, hands-on projects, and course assessments. Track your earned credentials from your learner profile.",
  },
  community: {
    eyebrow: "LEARN TOGETHER",
    title: "Your learning community",
    accent: "starts here.",
    description: "Ask questions, share what you are building, and learn alongside people working toward similar goals.",
  },
  "help-center": {
    eyebrow: "WE’RE HERE TO HELP",
    title: "How can we",
    accent: "help you?",
    description: "Find quick answers about learning, accounts, subscriptions, and using SkillVexa. If you need a hand, send us a message.",
  },
  "about-us": {
    eyebrow: "ABOUT SKILLVEXA",
    title: "Skills for the work",
    accent: "ahead.",
    description: "SkillVexa brings structured learning, practical projects, and career guidance together so learners can keep moving forward.",
  },
  faqs: {
    eyebrow: "FREQUENTLY ASKED QUESTIONS",
    title: "Good questions.",
    accent: "Clear answers.",
    description: "Learn how SkillVexa works, where to find your courses, and how to get support.",
  },
  "contact-us": {
    eyebrow: "CONTACT SKILLVEXA",
    title: "Let’s start a",
    accent: "conversation.",
    description: "Tell us what you need help with. Your message is saved securely so our team can follow up.",
  },
};

const helpQuestions = [
  {
    question: "How do I get started?",
    answer: "Browse the course catalog or explore career paths to find a learning goal that fits you. Create an account to enroll and keep your progress together.",
  },
  {
    question: "Where can I see my learning progress?",
    answer: "Sign in and open your learner dashboard. Your enrolled courses, saved learning state, and profile tools are available there.",
  },
  {
    question: "How do I access course materials?",
    answer: "Open an enrolled course from your dashboard. Lessons and available learning materials are shown with the course content.",
  },
  {
    question: "Where can I manage my account?",
    answer: "Sign in and open Settings from your dashboard to review your profile and account preferences.",
  },
  {
    question: "How can I get help with a course?",
    answer: "Use the Q&A Hub to ask a course-related question, or contact the SkillVexa team using the form on this page.",
  },
];

const articles = [
  {
    category: "Learning",
    title: "Make a learning plan you can actually follow",
    body: "Choose one career goal, break it into short study sessions, and pair each new concept with a practical exercise.",
    href: "/career-paths",
    action: "Explore career paths",
  },
  {
    category: "Projects",
    title: "Build a portfolio that shows your process",
    body: "A useful portfolio explains the question you set out to answer, the decisions you made, and what you learned from the result.",
    href: "/projects",
    action: "Find a project idea",
  },
  {
    category: "Career",
    title: "Turn course notes into interview stories",
    body: "Keep track of the challenges you solved while learning. Those examples can help you explain your thinking in an interview.",
    href: "/study-kit/course-notes",
    action: "Explore course notes",
  },
];

function PageHero({ content }) {
  return (
    <section className="px-4 pb-12 pt-12 sm:px-6 sm:pb-16 sm:pt-16 lg:px-[50px]">
      <div className="mx-auto max-w-[900px] text-center">
        <p className="text-sm font-semibold tracking-[0.16em] text-[#2563EB]">{content.eyebrow}</p>
        <h1 className="mt-4 font-display text-[36px] font-semibold leading-tight text-[#0F172A] sm:text-5xl lg:text-[60px]">
          {content.title} <span className="text-[#2563EB]">{content.accent}</span>
        </h1>
        <p className="mx-auto mt-5 max-w-[700px] text-base leading-7 text-[#636363] sm:text-lg">
          {content.description}
        </p>
      </div>
    </section>
  );
}

function ActionLink({ href, children, secondary = false }) {
  return (
    <Link
      href={href}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold transition-colors ${
        secondary
          ? "border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#2563EB] hover:text-[#2563EB]"
          : "bg-[#2563EB] text-white hover:bg-[#1d4ed8]"
      }`}
    >
      {children}<FiArrowUpRight aria-hidden="true" />
    </Link>
  );
}

function ContentCard({ icon: Icon, label, title, body, href, action }) {
  return (
    <article className="flex h-full flex-col rounded-2xl border border-[#E3F1FF] bg-white p-6 shadow-[0_8px_24px_rgba(15,23,42,0.06)] sm:p-7">
      {Icon ? <span className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#EFF4FF] text-[#2563EB]"><Icon size={22} /></span> : null}
      {label ? <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#2563EB]">{label}</p> : null}
      <h2 className="mt-2 text-xl font-semibold leading-7 text-[#0F172A]">{title}</h2>
      <p className="mt-3 flex-1 text-sm leading-6 text-[#636363]">{body}</p>
      {href && action ? <Link href={href} className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#2563EB] hover:underline">{action}<FiArrowRight /></Link> : null}
    </article>
  );
}

function PageSection({ children, className = "" }) {
  return <section className={`px-4 pb-16 sm:px-6 lg:px-[50px] ${className}`}><div className="mx-auto max-w-[1120px]">{children}</div></section>;
}

function CareerPathsContent() {
  const { items, loading, error } = useApiContent("public-career-path");
  return (
    <PageSection>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((path) => {
          const href = path.href || `/career-paths/${path.slug || path.id}`;
          return <ContentCard key={path.slug || path.id} icon={FiBriefcase} label={path.trackLabel || "Career track"} title={path.title || path.label} body={path.description || "Follow a guided path of courses, projects, and skills for this role."} href={href} action="Explore this path" />;
        })}
      </div>
      {loading ? <p className="py-8 text-center text-[#636363]">Loading career paths…</p> : null}
      {error ? <p role="alert" className="py-8 text-center text-red-700">Career paths could not be loaded: {error}</p> : null}
      {!loading && !error && !items.length ? <p className="py-8 text-center text-[#636363]">Career paths are not available right now. Please check back soon.</p> : null}
    </PageSection>
  );
}

function ProjectsContent() {
  const { projects } = useSiteConfig();
  return (
    <PageSection>
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {projects.items.map((project) => (
          <article key={project.id} className="overflow-hidden rounded-2xl border border-[#E3F1FF] bg-white shadow-[0_8px_24px_rgba(15,23,42,0.06)]">
            <div className="relative h-52 bg-[#EFF4FF]">
              <Image src={project.image} alt="" fill sizes="(max-width: 768px) 100vw, 360px" className="object-cover" />
            </div>
            <div className="p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#2563EB]">{project.type}</p>
              <h2 className="mt-2 text-xl font-semibold text-[#0F172A]">{project.title}</h2>
              <p className="mt-3 min-h-[72px] text-sm leading-6 text-[#636363]">{project.description}</p>
              <p className="mt-4 flex items-center gap-2 text-sm font-medium text-[#475569]"><FiClock />{project.duration}</p>
              <Link href="/courses" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#2563EB] hover:underline">Build the skills for this project <FiArrowRight /></Link>
            </div>
          </article>
        ))}
      </div>
    </PageSection>
  );
}

function BlogContent() {
  return (
    <PageSection>
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {articles.map((article) => <ContentCard key={article.title} icon={FiBookOpen} label={article.category} title={article.title} body={article.body} href={article.href} action={article.action} />)}
      </div>
    </PageSection>
  );
}

function CertificationsContent() {
  return (
    <>
      <PageSection>
        <div className="grid gap-5 md:grid-cols-3">
          <ContentCard icon={FiBookOpen} title="Learn with a goal" body="Explore courses and career paths to choose a structured learning goal and build the knowledge behind your credential." href="/courses" action="Browse courses" />
          <ContentCard icon={FiCheckCircle} title="Practice your skills" body="Apply concepts through guided learning activities and practical projects as you progress." href="/projects" action="Explore projects" />
          <ContentCard icon={FiAward} title="Review your credentials" body="Sign in to find certificates associated with your learner profile and career-track progress." href="/login?next=%2Fadmin%2Fcertificates" action="Open my certificates" />
        </div>
      </PageSection>
    </>
  );
}

function CommunityContent() {
  const user = useCurrentUser();
  const destination = user.id ? "/admin/qa-hub" : "/login?next=%2Fadmin%2Fqa-hub";
  return (
    <>
      <PageSection>
        <div className="grid gap-5 md:grid-cols-3">
          <ContentCard icon={FiHelpCircle} title="Ask and answer" body="Get unstuck by sharing a clear question, the lesson you are working on, and what you have tried so far." />
          <ContentCard icon={FiUsers} title="Learn with peers" body="Compare approaches, exchange ideas, and learn from other people working through similar topics." />
          <ContentCard icon={FiMessageCircle} title="Join the conversation" body="Use the learner Q&A Hub to browse discussions and take part in the community." href={destination} action={user.id ? "Open Q&A Hub" : "Sign in to join"} />
        </div>
      </PageSection>
    </>
  );
}

function AboutContent() {
  return (
    <PageSection>
      <div className="grid gap-5 md:grid-cols-3">
        <ContentCard icon={FiBookOpen} title="Learning with direction" body="Courses and career paths help learners organize their next steps around skills and roles they care about." />
        <ContentCard icon={FiBriefcase} title="Practice that matters" body="Projects give learners a way to apply concepts, develop their problem-solving process, and build evidence of their work." />
        <ContentCard icon={FiAward} title="Progress you can own" body="Track your learning in one place and use your profile to keep your achievements and career preparation moving forward." />
      </div>
      <div className="mt-12 rounded-3xl bg-[linear-gradient(180deg,#D5E2FF_0%,#FFE6BD_100%)] p-8 text-center sm:p-12">
        <h2 className="font-display text-3xl font-semibold text-[#0F172A]">Ready to build your next skill?</h2>
        <p className="mx-auto mt-3 max-w-2xl text-[#475569]">Explore learning options and choose a first step that fits your goals.</p>
        <div className="mt-6"><ActionLink href="/courses">Explore courses</ActionLink></div>
      </div>
    </PageSection>
  );
}

function FAQList({ questions }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="mx-auto flex max-w-[800px] flex-col gap-4">
      {questions.map((item, index) => (
        <article key={item.question} className="overflow-hidden rounded-2xl border border-[#E3F1FF] bg-[#F8FAFC]">
          <button type="button" className="flex w-full items-center justify-between gap-4 p-5 text-left sm:p-6" aria-expanded={open === index} onClick={() => setOpen(open === index ? -1 : index)}>
            <span className="font-medium text-[#0F172A]">{item.question}</span>
            <span aria-hidden="true" className="text-2xl leading-none text-[#2563EB]">{open === index ? "−" : "+"}</span>
          </button>
          {open === index ? <p className="px-5 pb-5 text-sm leading-6 text-[#636363] sm:px-6 sm:pb-6">{item.answer}</p> : null}
        </article>
      ))}
    </div>
  );
}

function HelpContent() {
  return (
    <>
      <PageSection><FAQList questions={helpQuestions} /></PageSection>
      <PageSection className="pt-0">
        <div className="rounded-2xl bg-[#EFF4FF] p-7 text-center sm:p-10">
          <h2 className="text-2xl font-semibold text-[#0F172A]">Still need a hand?</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[#636363]">Send our team a message and include the page or course you need help with.</p>
          <div className="mt-5"><ActionLink href="/contact-us">Contact support</ActionLink></div>
        </div>
      </PageSection>
    </>
  );
}

function FAQContent() {
  const questions = [
    ...helpQuestions.slice(0, 3),
    { question: "Can I learn at my own pace?", answer: "Yes. Learn at a pace that works for you and return to your enrolled course from your dashboard." },
    { question: "How do I choose a career path?", answer: "Browse career paths to see role descriptions, recommended skills, and related learning options." },
    { question: "How do I contact SkillVexa?", answer: "Use the contact form and our team will follow up using the email address you provide." },
  ];
  return <PageSection><FAQList questions={questions} /></PageSection>;
}

function ContactContent() {
  const siteConfig = useSiteConfig();
  const contactEmails = siteContactEmails(siteConfig);
  const contactPhones = siteContactPhones(siteConfig);
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "" });
  const [status, setStatus] = useState({ state: "idle", message: "" });
  const [submitting, setSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setSubmitting(true);
    setStatus({ state: "idle", message: "" });
    try {
      const result = await apiRequest("/api/contact", { method: "POST", body: JSON.stringify(form) });
      setForm({ name: "", email: "", subject: "", message: "" });
      setStatus({
        state: result.notificationSent ? "success" : "warning",
        message: result.message,
      });
    } catch (error) {
      setStatus({ state: "error", message: error.message || "Your message could not be sent. Please try again." });
    } finally {
      setSubmitting(false);
    }
  }

  const fieldClass = "mt-2 w-full rounded-lg border border-[#CBD5E1] bg-white px-4 py-3 text-sm text-[#0F172A] outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15";
  return (
    <PageSection>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <form onSubmit={submit} className="rounded-2xl border border-[#E3F1FF] bg-white p-6 shadow-[0_8px_24px_rgba(15,23,42,0.06)] sm:p-8">
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-medium text-[#334155]">Name<input required minLength={2} maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className={fieldClass} autoComplete="name" /></label>
            <label className="text-sm font-medium text-[#334155]">Email<input required type="email" maxLength={254} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className={fieldClass} autoComplete="email" /></label>
          </div>
          <label className="mt-5 block text-sm font-medium text-[#334155]">Subject <span className="font-normal text-[#64748B]">(optional)</span><input maxLength={180} value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} className={fieldClass} /></label>
          <label className="mt-5 block text-sm font-medium text-[#334155]">Message<textarea required minLength={10} maxLength={10000} rows={6} value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} className={`${fieldClass} resize-y`} /></label>
          {status.message ? <p role={status.state === "error" || status.state === "warning" ? "alert" : "status"} className={`mt-4 text-sm ${status.state === "error" ? "text-red-700" : status.state === "warning" ? "text-amber-800" : "text-green-700"}`}>{status.message}</p> : null}
          <button type="submit" disabled={submitting} className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#2563EB] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#1d4ed8] disabled:cursor-wait disabled:opacity-60">
            {submitting ? "Sending…" : "Send message"}<FiArrowRight />
          </button>
        </form>
        <aside className="h-fit rounded-2xl bg-[#F8FAFC] p-6">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#2563EB]"><FiMail size={22} /></span>
          <h2 className="mt-5 text-xl font-semibold text-[#0F172A]">Other ways to reach us</h2>
          {contactEmails.map((email) => <a key={email} className="mt-4 block break-all text-sm font-medium text-[#2563EB] hover:underline" href={`mailto:${email}`}>{email}</a>)}
          {contactPhones.map((phone) => <a key={phone} className="mt-3 block text-sm font-medium text-[#2563EB] hover:underline" href={`tel:${phone}`}>{phone}</a>)}
          <p className="mt-3 text-sm leading-6 text-[#636363]">{siteConfig.address}</p>
        </aside>
      </div>
    </PageSection>
  );
}

const legalCopy = {
  "terms-of-service": {
    content: [
      ["Using SkillVexa", "By using the platform, you agree to use your account for lawful learning and career-development purposes. Keep your sign-in details secure and provide accurate account information."],
      ["Learning materials and accounts", "Course materials and other platform content are provided for personal learning. Do not copy, redistribute, or misuse content or other learners’ contributions. You are responsible for activity performed through your account."],
      ["Subscriptions and access", "Some features or learning content may require a paid plan. Plan details and available access are shown before purchase; access can depend on your account status and the applicable plan."],
      ["Community conduct", "Be respectful and do not post unlawful, abusive, misleading, or private information about others. SkillVexa may restrict content or accounts that violate these terms."],
      ["Changes and support", "Platform features may change as SkillVexa improves. For questions about these terms or your account, contact us through the contact page."],
    ],
  },
  "privacy-policy": {
    content: [
      ["Information you provide", "SkillVexa uses the account details you submit, such as your name and email address, to provide account access and learning features. Messages submitted through the contact form are stored so the team can respond."],
      ["Learning and account data", "Course enrollment, progress, saved preferences, and profile information are used to provide and maintain your learner experience."],
      ["Platform operation", "SkillVexa processes information as needed to authenticate users, protect accounts, deliver requested features, and maintain the service. Payment processing, where offered, is handled through the configured payment flow."],
      ["Your choices", "Keep your account details current and contact SkillVexa with questions about your information or account. Do not submit sensitive personal information in public community posts."],
      ["Policy updates", "This page may be updated when platform practices change. Material changes will be reflected here with an updated policy."],
    ],
  },
};

function LegalContent({ kind }) {
  const [expanded, setExpanded] = useState(true);
  const sections = legalCopy[kind].content;
  return (
    <PageSection>
      <div className="mx-auto max-w-[850px]">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#F8FAFC] p-5">
          <div className="flex items-center gap-3 text-sm text-[#475569]"><FiShield className="text-[#2563EB]" />Clear information about using SkillVexa.</div>
          <button type="button" onClick={() => setExpanded(!expanded)} className="text-sm font-semibold text-[#2563EB] hover:underline">{expanded ? "Collapse sections" : "Expand sections"}</button>
        </div>
        <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E3F1FF] px-6 sm:px-8">
          {sections.map(([title, body]) => (
            <section key={title} className="py-6">
              <h2 className="text-lg font-semibold text-[#0F172A]">{title}</h2>
              {expanded ? <p className="mt-3 text-sm leading-7 text-[#636363]">{body}</p> : null}
            </section>
          ))}
        </div>
        <p className="mt-6 text-sm leading-6 text-[#64748B]">Questions? <Link href="/contact-us" className="font-semibold text-[#2563EB] hover:underline">Contact SkillVexa</Link>.</p>
      </div>
    </PageSection>
  );
}

export default function FooterDestinationPage({ page }) {
  const content = pageContent[page];
  if (!content && !legalCopy[page]) return null;

  return (
    <main>
      {content ? <PageHero content={content} /> : <PageHero content={{
        eyebrow: page === "privacy-policy" ? "YOUR INFORMATION" : "SKILLVEXA POLICIES",
        title: page === "privacy-policy" ? "Privacy" : "Terms &",
        accent: page === "privacy-policy" ? "policy." : "conditions.",
        description: page === "privacy-policy"
          ? "A clear overview of the information used to provide your SkillVexa account and learning experience."
          : "The basic terms for using SkillVexa learning and community features.",
      }} />}
      {page === "career-paths" ? <CareerPathsContent /> : null}
      {page === "projects" ? <ProjectsContent /> : null}
      {page === "blog" ? <BlogContent /> : null}
      {page === "certifications" ? <CertificationsContent /> : null}
      {page === "community" ? <CommunityContent /> : null}
      {page === "about-us" ? <AboutContent /> : null}
      {page === "help-center" ? <HelpContent /> : null}
      {page === "faqs" ? <FAQContent /> : null}
      {page === "contact-us" ? <ContactContent /> : null}
      {legalCopy[page] ? <LegalContent kind={page} /> : null}
    </main>
  );
}

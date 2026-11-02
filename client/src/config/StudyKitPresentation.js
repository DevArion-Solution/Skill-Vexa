export const resourceTypes = [
  { name: "All", href: "/study-kit", icon: "/images/study-kit/icon-all.svg" },
  { name: "Course Notes", href: "/study-kit/course-notes", icon: "/images/study-kit/icon-course-notes.svg" },
  { name: "Templates", href: "/study-kit/coding-templates", icon: "/images/study-kit/icon-templates.svg" },
  { name: "Infographics", href: "/study-kit/infographics", icon: "/images/study-kit/icon-infographics.svg" },
  { name: "Career Guides", href: "/career-kit/career-guides", icon: "/images/study-kit/icon-career-guides.svg" },
  { name: "Practice Exams", href: "/study-kit/practice-exams", icon: "/images/study-kit/icon-practice-exams.svg" },
];

export const configs = {
  all: { selected: "All", title: "Skill Vexa Resources Center", search: "Search Resources" },
  "course-notes": { selected: "Course Notes", tag: "COURSE NOTES", filters: [] },
  infographics: {
    selected: "Infographics",
    title: "Data Science and AI Infographics",
    search: "Search Infographics",
    intro: "Save yourself hours of browsing the internet and reading fragmented, outdated information. Our meticulously curated data and AI career guides assist you at every stage of your journey, providing the knowledge, support, and expert advice to find a job that aligns with your needs and interests.",
    filters: ["All", "Python", "Excel", "SQL", "Theory"],
    tag: "INFOGRAPHICS",
  },
  "career-guides": {
    selected: "Career Guides",
    title: "Data and AI Career Guides",
    search: "Search Career Guides",
    intro: "Save yourself hours of browsing the internet and reading fragmented, outdated information. Our meticulously curated data and AI career guides assist you at every stage of your journey, providing the knowledge, support, and expert advice to find a job that aligns with your needs and interests.",
    filters: [],
    tag: "CAREER GUIDES",
    rowGap: "lg:gap-y-[60px]",
  },
  "coding-templates": {
    selected: "Templates",
    title: "Data Science Templates",
    search: "Search Templates",
    intro: "Speed up your work with ready-to-use Python, SQL and Excel templates from SkillVexa instructors. Each one solves a common task—so you can stop starting from scratch and spend your time on the analysis that matters.",
    filters: ["All", "Python", "Excel", "SQL", "Theory"],
    tag: "TEMPLATES",
  },
  "practice-exams": {
    selected: "Practice Exams",
    title: "Data Science Practice Exams",
    search: "Search Practice Exams",
    intro: "Save yourself hours of browsing the internet and reading fragmented, outdated information. Our meticulously curated data and AI career guides assist you at every stage of your journey, providing the knowledge, support, and expert advice to find a job that aligns with your needs and interests.",
    filters: ["All", "Python", "Excel", "SQL", "Theory"],
    tag: "PRACTICE EXAMS",
  },
};

export const allSections = [
  { kind: "course-notes", heading: "Course Notes", link: "All Course Notes", href: "/study-kit/course-notes", description: "Course notes are the perfect complementary online data science study materials. They help you grasp fundamental concepts, refresh your memory when preparing for exams, and get a taste of our learning style." },
  { kind: "coding-templates", heading: "Templates", link: "All Templates", href: "/study-kit/coding-templates", description: "Ready-to-use Python, SQL and Excel templates that solve common data tasks, so you can skip the setup and spend your time on the analysis that matters." },
  { kind: "infographics", heading: "Infographics", link: "All Infographics", href: "/study-kit/infographics", description: "Visual one-page summaries of key data science and AI concepts. Perfect for quick revision, sharing with your team, or pinning next to your desk." },
  { kind: "career-guides", heading: "Career Guides", link: "All Career Guides", href: "/career-kit/career-guides", description: "Practical guides to data and AI careers, from choosing a role and building a portfolio to preparing for interviews and landing your first job." },
  { kind: "practice-exams", heading: "Practice Exams", link: "All Practice Exams", href: "/study-kit/practice-exams", description: "Test what you know with timed practice exams in Python, SQL, Excel and statistics, and see exactly where to focus before the real thing." },
];

export function itemsFor(kind, resources) {
  return resources.filter((item) => item.kind === kind);
}

export function matchesQuery(item, query) {
  return `${item.title} ${item.topic} ${item.description}`.toLowerCase().includes(query.trim().toLowerCase());
}

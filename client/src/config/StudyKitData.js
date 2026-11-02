const guide = (number) => `/images/study-kit/career-guide-${number}.png`;
const templateCover = "/images/study-kit/template-cover.png";
const infographicCovers = [templateCover, guide(4), guide(3), guide(2), guide(6), guide(5), templateCover, guide(4), guide(3)];
const careerCovers = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(guide);
const practiceCovers = Array(9).fill(templateCover);
const commonCovers = [
  "/images/courses/data-science.png",
  "/images/courses/data-visualization.png",
  "/images/courses/data-analytics.jpg",
  "/images/courses/artificial-intelligence.png",
  "/images/courses/python.png",
  "/images/courses/machine-learning.png",
  "/images/courses/web-development.png",
  "/images/courses/cloud-computing.png",
  "/images/courses/cybersecurity.png",
];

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
  "course-notes": {
    selected: "Course Notes",
    tag: "COURSE NOTES",
    covers: [guide(2), guide(4), templateCover],
    topics: ["Python", "SQL", "Theory"],
    titles: ["Intro to Python Course Notes", "SQL Fundamentals Course Notes", "Intro to AI Course Notes"],
    descriptions: [
      "Variables, loops, functions and the core data structures you need before starting any data project—summarised in clear, printable notes.",
      "SELECT, filtering, joins and aggregations explained step by step, with short queries you can run as you read.",
      "The key ideas behind artificial intelligence, machine learning and neural networks, explained in plain language with simple examples.",
    ],
  },
  infographics: {
    selected: "Infographics",
    title: "Data Science and AI Infographics",
    search: "Search Infographics",
    intro: "Save yourself hours of browsing the internet and reading fragmented, outdated information. Our meticulously curated data and AI career guides assist you at every stage of your journey, providing the knowledge, support, and expert advice to find a job that aligns with your needs and interests.",
    filters: ["All", "Python", "Excel", "SQL", "Theory"],
    tag: "INFOGRAPHICS",
    covers: infographicCovers,
    topics: Array(9).fill("Python"),
    titles: Array(9).fill("Intro to AI Course Notes"),
    descriptions: Array(9).fill("Set yourself up for success in artificial intelligence with our AI Interview Guide—a comprehensive collection of AI interview questions to help you excel and land your dream role. This guide is tailored to help you prepare with confidence."),
  },
  "career-guides": {
    selected: "Career Guides",
    title: "Data and AI Career Guides",
    search: "Search Career Guides",
    intro: "Save yourself hours of browsing the internet and reading fragmented, outdated information. Our meticulously curated data and AI career guides assist you at every stage of your journey, providing the knowledge, support, and expert advice to find a job that aligns with your needs and interests.",
    filters: [],
    tag: "CAREER GUIDES",
    covers: careerCovers,
    rowGap: "lg:gap-y-[60px]",
    topics: Array(9).fill("Artificial Intelligence"),
    titles: Array(9).fill("AI Interview Guide"),
    descriptions: Array(9).fill("Set yourself up for success in artificial intelligence with our AI Interview Guide—a comprehensive collection of AI interview questions to help you excel and land your dream role. This guide is tailored to help you prepare with confidence."),
  },
  "coding-templates": {
    selected: "Templates",
    title: "Data Science Templates",
    search: "Search Templates",
    intro: "Speed up your work with ready-to-use Python, SQL and Excel templates from SkillVexa instructors. Each one solves a common task—so you can stop starting from scratch and spend your time on the analysis that matters.",
    filters: ["All", "Python", "Excel", "SQL", "Theory"],
    tag: "TEMPLATES",
    covers: Array(9).fill(templateCover),
    topics: ["Excel", "Python", "Python", "SQL", "Python", "Theory", "Excel", "SQL", "Theory"],
    titles: [
      "15 Ways to Visualize Revenue",
      "Data Selection with pandas",
      "Indexing with .iloc[] and .loc[]",
      "Joining Tables in SQL",
      "Descriptive Statistics in Python",
      "Statistics Formula Sheet",
      "Pivot Table Dashboard",
      "Window Functions Cheat Sheet",
      "Machine Learning Glossary",
    ],
    descriptions: [
      "An Excel workbook with fifteen revenue charts—from simple columns to waterfall and Pareto charts. Paste in your numbers and pick the view that tells your story best.",
      "A notebook that shows how to select rows, columns and subsets from a DataFrame, with short examples you can copy straight into your own projects.",
      "Learn the difference between position-based and label-based indexing in pandas with side-by-side examples and common mistakes to avoid.",
      "Ready-made SQL queries for INNER, LEFT, RIGHT and FULL joins, with sample tables so you can see exactly which rows each join returns.",
      "Get a quick overview of any dataset with describe(), value counts and grouped summaries—all in one reusable notebook.",
      "Every core statistics formula on one page—mean, variance, confidence intervals and hypothesis tests—with a plain-English note on when to use each.",
      "A clean Excel dashboard built on pivot tables and slicers. Swap in your data and get an interactive report in minutes.",
      "Ranking, running totals and moving averages with SQL window functions—explained with short, practical examples.",
      "Clear, one-line definitions of the machine learning terms you will meet most often, from overfitting to cross-validation, grouped by topic.",
    ],
  },
  "practice-exams": {
    selected: "Practice Exams",
    title: "Data Science Practice Exams",
    search: "Search Practice Exams",
    intro: "Save yourself hours of browsing the internet and reading fragmented, outdated information. Our meticulously curated data and AI career guides assist you at every stage of your journey, providing the knowledge, support, and expert advice to find a job that aligns with your needs and interests.",
    filters: ["All", "Python", "Excel", "SQL", "Theory"],
    tag: "PRACTICE EXAMS",
    covers: practiceCovers,
    topics: Array(9).fill("Python"),
    titles: Array(9).fill("Intro to AI Course Notes"),
    descriptions: Array(9).fill("Set yourself up for success in artificial intelligence with our AI Interview Guide—a comprehensive collection of AI interview questions to help you excel and land your dream role. This guide is tailored to help you prepare with confidence."),
  },
};

export const allSections = [
  { kind: "course-notes", heading: "Course Notes", link: "All Course Notes", href: "/study-kit/course-notes", description: "Course notes are the perfect complementary online data science study materials. They help you grasp fundamental concepts, refresh your memory when preparing for exams, and get a taste of our learning style." },
  { kind: "coding-templates", heading: "Templates", link: "All Templates", href: "/study-kit/coding-templates", description: "Ready-to-use Python, SQL and Excel templates that solve common data tasks, so you can skip the setup and spend your time on the analysis that matters." },
  { kind: "infographics", heading: "Infographics", link: "All Infographics", href: "/study-kit/infographics", description: "Visual one-page summaries of key data science and AI concepts. Perfect for quick revision, sharing with your team, or pinning next to your desk." },
  { kind: "career-guides", heading: "Career Guides", link: "All Career Guides", href: "/career-kit/career-guides", description: "Practical guides to data and AI careers, from choosing a role and building a portfolio to preparing for interviews and landing your first job." },
  { kind: "practice-exams", heading: "Practice Exams", link: "All Practice Exams", href: "/study-kit/practice-exams", description: "Test what you know with timed practice exams in Python, SQL, Excel and statistics, and see exactly where to focus before the real thing." },
];

const resourceRecords = Object.entries(configs)
  .filter(([kind]) => kind !== "all")
  .flatMap(([kind, config]) => config.titles.map((title, index) => ({
    id: `${kind}-${index}`,
    title,
    kind,
    topic: config.topics[index],
    description: config.descriptions[index],
    image: config.covers?.[index] ?? commonCovers[index],
  })));

const noteImages = [
  "/images/interview/video-cover.png",
  "/images/reviews/hero-mosaic.png",
  "/images/outcomes/hero.png",
  "/images/interview/hero.png",
  "/images/interview/how-it-works.png",
  "/images/outcomes/device-phone.png",
  "/images/interview/video-cover.png",
  "/images/reviews/hero-mosaic.png",
  "/images/outcomes/hero.png",
];
const noteDescription = "Set yourself up for success in artificial intelligence with our AI Interview Guide—a comprehensive collection of AI interview questions to help you excel and land your dream role. This guide is tailored to help you prepare with confidence.";
const courseNotesPageRecords = noteImages.map((image, index) => ({
  id: `course-note-${index + 1}`,
  title: "Intro to AI Course Notes",
  kind: "course-notes",
  topic: "Python",
  description: noteDescription,
  image,
  courseNotesPage: true,
  relatedCourseHref: "/courses/machine-learning",
}));

export const studyKitResources = [...resourceRecords, ...courseNotesPageRecords];

export function itemsFor(kind, resources = studyKitResources) {
  return resources.filter((item) => item.kind === kind);
}

export function matchesQuery(item, query) {
  return `${item.title} ${item.topic} ${item.description}`.toLowerCase().includes(query.trim().toLowerCase());
}

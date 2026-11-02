import bcrypt from "bcryptjs";
import { readFile } from "node:fs/promises";
import { pool } from "./db.js";
import { config } from "./config.js";

const catalogModules = await import("../../client/src/config/DashboardData.js");
const siteModule = await import("../../client/src/config/SiteConfig.js");
const flashcardModule = await import("../../client/src/config/FlashcardsData.js");
const studyKitModule = await import("../../client/src/config/StudyKitData.js");
const adminConfigPath = new URL("../../client/src/config/AdminContent.js", import.meta.url);
const dashboardDataUrl = new URL("../../client/src/config/DashboardData.js", import.meta.url).href;
const projectDetailsUrl = new URL("../../client/src/lib/projectDetails.js", import.meta.url).href;
const adminConfigSource = (await readFile(adminConfigPath, "utf8"))
  .replace('from "@/config/DashboardData"', `from "${dashboardDataUrl}"`)
  .replace('from "@/lib/projectDetails"', `from "${projectDetailsUrl}"`);
const adminConfigModule = await import(`data:text/javascript;base64,${Buffer.from(adminConfigSource).toString("base64")}`);

const catalogs = [
  ["course", catalogModules.dashboardCourses],
  ["career-track", catalogModules.dashboardTracks.map((track) => {
    const details = adminConfigModule.getTrackDetails(track.id);
    const { courses: _enrichedCourses, curriculum: _curriculum, ...safeDetails } = details || {};
    return { ...track, ...safeDetails, courses: track.courses };
  })],
  ["project", catalogModules.dashboardProjects.map((project) => ({
    ...project,
    ...adminConfigModule.getProjectDetails(project.id),
  }))],
  ["exam", catalogModules.dashboardExams.map((exam) => ({
    ...exam,
    questions: adminConfigModule.practiceQuestions,
  }))],
  ["public-course", siteModule.getAllCourses()],
  ["public-career-path", siteModule.getAllCareerPaths()],
  ["study-resource", studyKitModule.studyKitResources],
];

try {
  const passwordHash = await bcrypt.hash(config.ADMIN_PASSWORD, 12);
  await pool.query(
    `INSERT INTO users (email, full_name, password_hash, role, email_verified_at)
     VALUES (lower($1), $2, $3, 'admin', now())
     ON CONFLICT ((lower(email))) DO UPDATE SET role = 'admin', updated_at = now()`,
    [config.ADMIN_EMAIL, config.ADMIN_NAME, passwordHash],
  );
  for (const [type, records] of catalogs) {
    for (const record of records) {
      const id = record.id || record.slug;
      const title = record.title || record.label || id;
      const data = { ...record };
      delete data.id;
      delete data.slug;
      delete data.title;
      await insertContent(type, id, title, data);
    }
  }
  for (const [key, items] of Object.entries(adminConfigModule)
    .filter(([name, value]) => name !== "practiceQuestions" && Array.isArray(value))) {
    await insertContent("config", key, key, { items });
  }
  await insertContent("config", "channelMessages", "channelMessages", { value: adminConfigModule.channelMessages });
  await insertContent("config", "siteConfig", "siteConfig", { value: siteModule.siteConfig });
  await insertContent("config", "flashcardDeckAuthor", "flashcardDeckAuthor", { value: flashcardModule.deckAuthor });
  for (const [index, deck] of flashcardModule.flashcardDecks.entries()) {
    const data = { ...deck };
    const slug = data.slug || data.id || `deck-${index + 1}`;
    delete data.slug;
    delete data.id;
    const title = data.title || slug;
    delete data.title;
    await insertContent("flashcard-deck", slug, title, data);
  }
  await insertContent("config", "flashcardsFaq", "flashcardsFaq", { items: flashcardModule.flashcardsFaq });
  console.info("Admin account, catalogs, and initial configuration data are ready.");
} finally {
  await pool.end();
}

async function insertContent(type, slug, title, data) {
  await pool.query(
    `INSERT INTO content_items (content_type, slug, title, data, published)
     VALUES ($1, $2, $3, $4::jsonb, true)
     ON CONFLICT (content_type, slug) DO UPDATE
       SET data = EXCLUDED.data || content_items.data, updated_at = now()
       WHERE content_items.data <> (EXCLUDED.data || content_items.data)`,
    [type, slug, title, JSON.stringify(data)],
  );
}

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import test from "node:test";

process.env.NODE_ENV = "test";

const [{ app }, { pool }] = await Promise.all([
  import("./server.js"),
  import("./db.js"),
]);

test("anonymous, learner, and admin permissions and persistence", async () => {
  const suffix = randomUUID();
  const password = "Role-e2e-test-password-492!";
  const studentEmail = `e2e-student-${suffix}@example.invalid`;
  const peerEmail = `e2e-peer-${suffix}@example.invalid`;
  const adminEmail = `e2e-admin-${suffix}@example.invalid`;
  const freeSlug = `e2e-course-${suffix}`;
  const premiumSlug = `e2e-premium-${suffix}`;
  const initialCourseData = {
    description: "Initial course description",
    headline: "Initial headline",
    heroDescription: "Initial hero description",
    rating: "3.5",
    reviewCount: 12,
    learners: 25,
    lessons: 1,
    duration: "1 hour",
    durationBand: "1-2 hours",
    difficulty: "Beginner",
    topic: "Initial topic",
    technology: "Initial technology",
    track: "Initial track",
    tracks: ["Initial track"],
    instructors: ["Initial instructor"],
    languages: ["English"],
    enrolled: "25 learners enrolled",
    cpeCredits: "1",
    fieldOfStudy: "Initial field",
    deliveryMethod: "Online",
    accreditation: "Initial accreditation",
    overviewParagraphs: ["Initial overview"],
    learnItems: ["Initial outcome"],
    topics: ["Initial topic"],
    instructor: { name: "Initial instructor", firstName: "Initial", role: "Teacher", image: "/initial.png", linkedin: "https://example.invalid/initial" },
    curriculumIntro: "Initial curriculum introduction",
    curriculum: [{ title: "Initial section", items: [{ id: "initial-lesson", type: "lesson", title: "Initial lesson" }] }],
    certificates: { heading: "Initial certificate", paragraphs: ["Initial certificate details"], images: ["/initial-certificate.png"] },
    howItWorks: { heading: "Initial process", tabs: [{ id: "initial-step", label: "Initial", title: "Initial step", body: "Initial step details", image: "/initial-step.png" }] },
    studentReviews: [{ name: "Initial learner", role: "Initial role", rating: "3", body: "Initial review", image: "/initial-review.png" }],
    image: "/initial-course.png",
    previewImage: "/initial-preview.png",
    badge: { label: "Initial badge", variant: "bestseller" },
    tags: ["Initial tag"],
    isNew: false,
    materials: [],
  };
  const updatedCourseData = {
    description: "Updated course description",
    headline: "Updated headline",
    heroDescription: "Updated hero description",
    rating: "4.9",
    reviewCount: 87,
    learners: 250,
    lessons: 2,
    duration: "2 weeks",
    durationBand: "3-4 hours",
    difficulty: "Advanced",
    topic: "Updated topic",
    technology: "Updated technology",
    track: "Updated track",
    tracks: ["Updated track", "Secondary track"],
    instructors: ["Updated instructor", "Second instructor"],
    languages: ["English", "Urdu", "Hindi"],
    enrolled: "250 learners enrolled",
    cpeCredits: "6",
    fieldOfStudy: "Updated field",
    deliveryMethod: "Self study",
    accreditation: "Updated accreditation",
    overviewParagraphs: ["Updated overview", "Second overview paragraph"],
    learnItems: ["Updated outcome", "Second outcome"],
    topics: ["Updated topic", "Second topic"],
    instructor: { name: "Updated instructor", firstName: "Updated", role: "Senior Teacher", image: "/updated.png", linkedin: "https://example.invalid/updated" },
    curriculumIntro: "Updated curriculum introduction",
    curriculum: [{
      title: "Updated section",
      items: [
        { id: "updated-lesson-1", type: "lesson", title: "Updated lesson" },
        {
          id: "updated-exercise",
          type: "exercise",
          title: "Updated exercise",
          instructions: "Submit an updated written exercise.",
          submissionType: "text",
          maximumMarks: 100,
          passingMarks: 60,
          evaluationCriteria: ["Accuracy"],
          resources: [],
        },
        {
          id: "updated-exam",
          type: "exam",
          title: "Updated exam",
          instructions: "Answer every question.",
          durationMinutes: 45,
          passingMarks: 2,
          questions: [{ type: "mcq", question: "Updated question?", options: ["No", "Yes"], answer: 1, marks: 3 }],
        },
      ],
    }],
    certificates: { heading: "Updated certificate", paragraphs: ["Updated certificate details"], images: ["/updated-certificate.png", "/updated-certificate-preview.png"] },
    howItWorks: { heading: "Updated process", tabs: [{ id: "updated-step", label: "Updated", title: "Updated step", body: "Updated step details", image: "/updated-step.png" }] },
    studentReviews: [{ name: "Updated learner", role: "Updated role", rating: "5", body: "Updated review", image: "/updated-review.png" }],
    image: "/updated-course.png",
    previewImage: "/updated-preview.png",
    badge: { label: "Updated badge", variant: "trending" },
    tags: ["Updated tag"],
    isNew: true,
    materials: [],
  };
  const stateKey = `e2e-state-${suffix}`;
  const communityPosts = [];
  const mediaIds = [];
  let freeCourseCreated = false;
  let premiumCourseCreated = false;

  const passwordHash = await bcrypt.hash(password, 10);
  const fixtures = await pool.query(
    `INSERT INTO users (full_name, email, password_hash, role, email_verified_at)
     VALUES
       ('E2E Student', $1, $4, 'student', now()),
       ('E2E Peer', $2, $4, 'student', now()),
       ('E2E Admin', $3, $4, 'admin', now())
     RETURNING id, email`,
    [studentEmail, peerEmail, adminEmail, passwordHash],
  );
  const student = fixtures.rows.find((user) => user.email === studentEmail);
  const peer = fixtures.rows.find((user) => user.email === peerEmail);
  const admin = fixtures.rows.find((user) => user.email === adminEmail);

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function request(path, { method = "GET", cookie, body, headers = {} } = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...(cookie ? { cookie } : {}),
        ...headers,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const payload = response.status === 204 ? null : await response.json();
    return { response, payload };
  }

  async function requestRaw(path, { method = "POST", cookie, body, headers = {} } = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { ...(cookie ? { cookie } : {}), ...headers },
      body,
    });
    const payload = await response.json();
    return { response, payload };
  }

  async function login(email) {
    const { response, payload } = await request("/api/auth/login", {
      method: "POST",
      body: { email, password },
    });
    assert.equal(response.status, 200);
    const cookie = (response.headers.get("set-cookie") || "").split(";")[0];
    assert.match(cookie, /^skillvexa_session=/);
    return cookie;
  }

  try {
    const studentCookie = await login(studentEmail);
    const peerCookie = await login(peerEmail);
    const adminCookie = await login(adminEmail);

    const health = await request("/api/health");
    assert.equal(health.response.status, 200);
    assert.equal(health.payload.database, "connected");

    for (const [path, options] of [
      ["/api/me/state", {}],
      ["/api/me/enrollments", {}],
      ["/api/community/posts?kind=question", {}],
      ["/api/admin/content/course", {}],
      ["/api/admin/users", {}],
      ["/api/admin/content/course", { method: "POST", body: { slug: "unauthorized", title: "No", data: {} } }],
    ]) {
      const { response } = await request(path, options);
      assert.equal(response.status, 401, `anonymous access should be denied: ${path}`);
    }

    const publicCourses = await request("/api/content/course");
    assert.equal(publicCourses.response.status, 200);
    assert.ok(Array.isArray(publicCourses.payload.items));
    assert.ok(publicCourses.payload.items.length >= 133);

    const createdFree = await request("/api/admin/content/course", {
      method: "POST",
      cookie: adminCookie,
      body: {
        slug: freeSlug,
        title: "Temporary E2E Course",
        data: {
          description: "Test-only course",
          curriculum: [{
            number: 1,
            title: "Test section",
            items: [
              { id: "lesson-1", type: "lesson", title: "Test video" },
              { id: "reading-1", type: "reading", title: "Test notes", content: "Persistent reading notes." },
              {
                id: "quiz-1",
                type: "quiz",
                title: "Test quiz",
                questions: [{ question: "Which choice is correct?", options: ["Wrong", "Correct"], answer: 1, explanation: "The second choice is correct." }],
              },
              {
                id: "exercise-1",
                type: "exercise",
                title: "Test exercise",
                description: "Submit a written response and an attachment.",
                instructions: "Explain the solution and attach your supporting file.",
                submissionType: "text_file",
                maximumMarks: 100,
                passingMarks: 60,
                evaluationCriteria: ["Correctness", "Clarity"],
                resources: ["https://example.invalid/resource"],
              },
              {
                id: "exam-1",
                type: "exam",
                title: "Test exam",
                instructions: "Answer the multiple-choice, true/false, and short-answer questions.",
                durationMinutes: 30,
                passingMarks: 4,
                questions: [
                  { type: "mcq", question: "Which choice is correct?", options: ["Wrong", "Correct"], answer: 1, marks: 2 },
                  { type: "true_false", question: "Skill Vexa is an LMS.", answer: true, marks: 2 },
                  { type: "short_answer", question: "Name the course platform.", answer: "Skill Vexa", marks: 2 },
                ],
              },
            ],
          }],
          materials: [],
        },
        published: true,
        accessLevel: "free",
      },
    });
    assert.equal(createdFree.response.status, 201);
    freeCourseCreated = true;
    const publicCourseData = await request(`/api/content/course/${freeSlug}`, { cookie: studentCookie });
    assert.equal(publicCourseData.response.status, 200);
    assert.equal(publicCourseData.payload.item.curriculum[0].items[1].content, "Persistent reading notes.");
    assert.equal("answer" in publicCourseData.payload.item.curriculum[0].items[2].questions[0], false);
    const checkedIncorrectAnswer = await request(`/api/content/course/${freeSlug}/quiz/answer`, {
      method: "POST",
      cookie: studentCookie,
      body: { itemId: "quiz-1", questionIndex: 0, answerIndex: 0 },
    });
    assert.deepEqual(checkedIncorrectAnswer.payload, {
      correct: false,
      correctIndex: 1,
      correctAnswer: "Correct",
      explanation: "The second choice is correct.",
    });
    const checkedCorrectAnswer = await request(`/api/content/course/${freeSlug}/quiz/answer`, {
      method: "POST",
      cookie: studentCookie,
      body: { itemId: "quiz-1", questionIndex: 0, answerIndex: 1 },
    });
    assert.equal(checkedCorrectAnswer.response.status, 200);
    assert.equal(checkedCorrectAnswer.payload.correct, true);
    assert.equal((await request(`/api/content/course/${freeSlug}/quiz/answer`, {
      method: "POST",
      cookie: studentCookie,
      body: { itemId: "quiz-1", questionIndex: 5, answerIndex: 1 },
    })).response.status, 404);
    const publicExam = publicCourseData.payload.item.curriculum[0].items[4];
    assert.equal("answer" in publicExam.questions[0], false);
    assert.equal(publicCourseData.payload.item.curriculum[0].items[3].maximumMarks, 100);

    const upload = await requestRaw(`/api/content/course/${freeSlug}/exercises/exercise-1/submission-file`, {
      cookie: studentCookie,
      body: Buffer.from("test attachment"),
      headers: {
        "Content-Type": "application/octet-stream",
        "X-File-Name": encodeURIComponent("exercise-response.txt"),
        "X-File-Type": "text/plain",
      },
    });
    assert.equal(upload.response.status, 201);
    const attachmentId = upload.payload.attachment.id;
    mediaIds.push(attachmentId);
    const uploadedContent = await fetch(`${baseUrl}/api/media/${attachmentId}`, { headers: { cookie: studentCookie } });
    assert.equal(uploadedContent.status, 200);
    assert.equal(await uploadedContent.text(), "test attachment");
    const exerciseSubmission = await request(`/api/content/course/${freeSlug}/exercises/exercise-1/submissions`, {
      method: "POST",
      cookie: studentCookie,
      body: { text: "My exercise response.", attachmentId },
    });
    assert.equal(exerciseSubmission.response.status, 201);
    assert.equal(exerciseSubmission.payload.submission.status, "submitted");
    assert.equal(exerciseSubmission.payload.submission.text, "My exercise response.");
    const learnerSubmissions = await request(`/api/content/course/${freeSlug}/exercises/exercise-1/submissions`, { cookie: studentCookie });
    assert.equal(learnerSubmissions.payload.items[0].attachment.fileName, "exercise-response.txt");
    assert.deepEqual((await request(`/api/content/course/${freeSlug}/exercises/exercise-1/submissions`, { cookie: peerCookie })).payload.items, []);
    const adminSubmissions = await request(`/api/content/course/${freeSlug}/exercises/exercise-1/submissions`, { cookie: adminCookie });
    assert.equal(adminSubmissions.payload.items[0].learnerEmail, studentEmail);
    const gradedSubmission = await request(`/api/admin/content/course/${freeSlug}/exercises/exercise-1/submissions/${exerciseSubmission.payload.submission.id}/grade`, {
      method: "PATCH",
      cookie: adminCookie,
      body: { marksAwarded: 85, feedback: "Clear explanation." },
    });
    assert.equal(gradedSubmission.payload.submission.status, "graded");
    assert.equal(gradedSubmission.payload.submission.marksAwarded, 85);
    const learnerGrade = await request(`/api/content/course/${freeSlug}/exercises/exercise-1/submissions`, { cookie: studentCookie });
    assert.equal(learnerGrade.payload.items[0].feedback, "Clear explanation.");
    assert.equal((await request(`/api/admin/content/course/${freeSlug}/exercises/exercise-1/submissions/${exerciseSubmission.payload.submission.id}/grade`, {
      method: "PATCH",
      cookie: adminCookie,
      body: { marksAwarded: 101, feedback: "Invalid grade." },
    })).response.status, 400);

    const startedExam = await request(`/api/content/course/${freeSlug}/exams/exam-1/attempts`, {
      method: "POST",
      cookie: studentCookie,
      body: {},
    });
    assert.equal(startedExam.response.status, 201);
    assert.equal(startedExam.payload.questions.length, 3);
    assert.equal("answer" in startedExam.payload.questions[0], false);
    const savedAnswers = [1, true, "Skill Vexa"];
    assert.equal((await request(`/api/content/course/${freeSlug}/exams/exam-1/attempts/${startedExam.payload.attemptId}`, {
      method: "PATCH",
      cookie: studentCookie,
      body: { answers: savedAnswers },
    })).response.status, 200);
    const resumedExam = await request(`/api/content/course/${freeSlug}/exams/exam-1/attempts`, {
      method: "POST",
      cookie: studentCookie,
      body: {},
    });
    assert.equal(resumedExam.payload.attemptId, startedExam.payload.attemptId);
    assert.deepEqual(resumedExam.payload.answers, savedAnswers);
    const examSubmission = await request(`/api/content/course/${freeSlug}/exams/exam-1/submit`, {
      method: "POST",
      cookie: studentCookie,
      body: { attemptId: startedExam.payload.attemptId, answers: savedAnswers },
    });
    assert.equal(examSubmission.response.status, 200);
    assert.equal(examSubmission.payload.attempt.status, "submitted");
    assert.equal(examSubmission.payload.attempt.score, 4);
    assert.equal(examSubmission.payload.attempt.passed, null);
    assert.equal(examSubmission.payload.attempt.pendingManualGrading, true);
    assert.equal(examSubmission.payload.attempt.questions[2].answer, "Skill Vexa");
    assert.equal((await request(`/api/content/course/${freeSlug}/exams/exam-1/submit`, {
      method: "POST",
      cookie: studentCookie,
      body: { attemptId: startedExam.payload.attemptId, answers: savedAnswers },
    })).response.status, 409);
    const adminAttempts = await request(`/api/content/course/${freeSlug}/exams/exam-1/attempts`, { cookie: adminCookie });
    assert.equal(adminAttempts.payload.items[0].learner, "E2E Student");
    assert.deepEqual(adminAttempts.payload.items[0].answers, savedAnswers);
    const gradedAttempt = await request(`/api/admin/content/course/${freeSlug}/exams/exam-1/attempts/${startedExam.payload.attemptId}/grade`, {
      method: "PATCH",
      cookie: adminCookie,
      body: { questionMarks: [2, 2, 2], feedback: "All questions correct." },
    });
    assert.equal(gradedAttempt.payload.attempt.status, "graded");
    assert.equal(gradedAttempt.payload.attempt.score, 6);
    assert.equal(gradedAttempt.payload.attempt.passed, true);
    const persistedExamResult = await request(`/api/content/course/${freeSlug}/exams/exam-1/attempts`, { cookie: studentCookie });
    assert.equal(persistedExamResult.payload.items[0].score, 6);
    assert.equal(persistedExamResult.payload.items[0].feedback, "All questions correct.");

    const createdPremium = await request("/api/admin/content/course", {
      method: "POST",
      cookie: adminCookie,
      body: { slug: premiumSlug, title: "Temporary Premium Course", data: initialCourseData, published: true, accessLevel: "premium" },
    });
    assert.equal(createdPremium.response.status, 201);
    premiumCourseCreated = true;
    const createdPremiumDetail = await request(`/api/content/course/${premiumSlug}`, { cookie: adminCookie });
    assert.equal(createdPremiumDetail.response.status, 200);
    assert.deepEqual(createdPremiumDetail.payload.item, {
      ...initialCourseData,
      id: premiumSlug,
      title: "Temporary Premium Course",
      accessLevel: "premium",
      updatedAt: createdPremiumDetail.payload.item.updatedAt,
    });

    assert.equal((await request(`/api/content/course/${freeSlug}`)).response.status, 200);
    const anonymousPremium = await request(`/api/content/course/${premiumSlug}`);
    assert.equal(anonymousPremium.response.status, 403);
    assert.equal(anonymousPremium.payload.code, "PREMIUM_SUBSCRIPTION_REQUIRED");
    assert.equal((await request(`/api/content/course/${premiumSlug}`, { cookie: studentCookie })).response.status, 403);
    assert.equal((await request(`/api/content/course/${premiumSlug}`, { cookie: adminCookie })).response.status, 200);

    for (const path of ["/api/admin/content/course", "/api/admin/users"]) {
      assert.equal((await request(path, { cookie: studentCookie })).response.status, 403);
    }
    assert.equal((await request("/api/admin/content/course", {
      method: "POST",
      cookie: studentCookie,
      body: { slug: `nope-${suffix}`, title: "Forbidden", data: {}, published: true },
    })).response.status, 403);
    for (const method of ["PUT", "DELETE"]) {
      assert.equal((await request(`/api/admin/content/course/${freeSlug}`, {
        method,
        cookie: studentCookie,
        body: method === "PUT" ? { title: "Forbidden", data: {}, published: true } : undefined,
      })).response.status, 403);
    }

    const enrollment = await request("/api/me/enrollments", {
      method: "POST",
      cookie: studentCookie,
      body: { contentType: "course", contentSlug: freeSlug },
    });
    assert.equal(enrollment.response.status, 201);
    const duplicateEnrollment = await request("/api/me/enrollments", {
      method: "POST",
      cookie: studentCookie,
      body: { contentType: "course", contentSlug: freeSlug },
    });
    assert.equal(duplicateEnrollment.response.status, 201);
    const enrolledCourses = await request("/api/me/enrollments", { cookie: studentCookie });
    const enrolledCourse = enrolledCourses.payload.items.find((item) => item.content_slug === freeSlug);
    assert.ok(enrolledCourse);
    assert.equal(enrolledCourse.data.curriculum[0].items[1].content, "Persistent reading notes.");
    assert.equal("answer" in enrolledCourse.data.curriculum[0].items[2].questions[0], false);
    const premiumEnrollment = await request("/api/me/enrollments", {
      method: "POST",
      cookie: studentCookie,
      body: { contentType: "course", contentSlug: premiumSlug },
    });
    assert.equal(premiumEnrollment.response.status, 403);

    const savedState = { completed: ["lesson-1"], notes: ["saved in Neon"] };
    assert.equal((await request(`/api/me/state/${stateKey}`, { method: "PUT", cookie: studentCookie, body: { value: savedState } })).response.status, 200);
    assert.deepEqual((await request(`/api/me/state/${stateKey}`, { cookie: studentCookie })).payload.value, savedState);
    assert.ok((await request("/api/me/state", { cookie: studentCookie })).payload.items.some((item) => item.key === stateKey));
    assert.equal((await request(`/api/me/state/${stateKey}`, { method: "DELETE", cookie: studentCookie })).response.status, 204);
    assert.equal((await request(`/api/me/state/${stateKey}`, { cookie: studentCookie })).response.status, 404);
    assert.equal((await request("/api/me/state/invalid%20key", { method: "PUT", cookie: studentCookie, body: { value: 1 } })).response.status, 400);

    assert.equal((await request("/api/auth/profile", { cookie: studentCookie })).response.status, 200);
    const profileUpdate = await request("/api/auth/profile", {
      method: "PATCH",
      cookie: studentCookie,
      body: { name: "Updated E2E Student" },
    });
    assert.equal(profileUpdate.response.status, 200);
    assert.equal(profileUpdate.payload.user.name, "Updated E2E Student");
    assert.equal((await request("/api/auth/me", { cookie: studentCookie })).payload.user.name, "Updated E2E Student");

    const question = await request("/api/community/posts", {
      method: "POST",
      cookie: studentCookie,
      body: {
        kind: "question",
        title: "E2E test question?",
        body: "This question is created for the role integration test.",
        courseSlug: freeSlug,
        sectionNumber: 1,
        sectionTitle: "Test section",
        lessonId: "lesson-1",
        lessonTitle: "Test video",
      },
    });
    assert.equal(question.response.status, 201);
    communityPosts.push(question.payload.item.id);
    assert.equal(question.payload.item.courseSlug, freeSlug);
    assert.equal(question.payload.item.sectionTitle, "Test section");
    const learnerQuestions = await request("/api/community/posts?kind=question", { cookie: studentCookie });
    assert.ok(learnerQuestions.payload.items.some((item) => item.id === question.payload.item.id));
    const adminNotifications = await request("/api/admin/qa-hub/notifications", { cookie: adminCookie });
    assert.ok(adminNotifications.payload.items.some((item) => item.id === question.payload.item.id));
    const adminQuestionList = await request("/api/admin/qa-hub/questions", { cookie: adminCookie });
    const questionDetails = adminQuestionList.payload.items.find((item) => item.id === question.payload.item.id);
    assert.equal(questionDetails.authorEmail, studentEmail);
    assert.equal(questionDetails.lessonTitle, "Test video");
    assert.equal((await request(`/api/community/posts/${question.payload.item.id}/reactions`, {
      method: "POST",
      cookie: studentCookie,
      body: { reaction: "vote", active: true },
    })).response.status, 204);
    const reply = await request(`/api/community/posts/${question.payload.item.id}/comments`, {
      method: "POST",
      cookie: adminCookie,
      body: { body: "A test-only answer to confirm comments persist." },
    });
    assert.equal(reply.response.status, 201);
    assert.equal(reply.payload.comment.isAdmin, true);
    const answeredQuestion = await request("/api/community/posts?kind=question", { cookie: studentCookie });
    assert.equal(answeredQuestion.payload.items.find((item) => item.id === question.payload.item.id).comments[0].text, "A test-only answer to confirm comments persist.");
    assert.equal((await request("/api/admin/qa-hub/notifications", { cookie: adminCookie })).payload.items.some((item) => item.id === question.payload.item.id), false);
    assert.equal((await request(`/api/community/posts/${question.payload.item.id}`, { method: "DELETE", cookie: peerCookie })).response.status, 403);
    assert.equal((await request(`/api/community/posts/${question.payload.item.id}`, { method: "DELETE", cookie: studentCookie })).response.status, 204);
    communityPosts.pop();

    const adminContent = await request("/api/admin/content/course", { cookie: adminCookie });
    assert.equal(adminContent.response.status, 200);
    assert.ok(adminContent.payload.items.some((item) => item.slug === freeSlug));
    const updateContent = await request(`/api/admin/content/course/${freeSlug}`, {
      method: "PUT",
      cookie: adminCookie,
      body: {
        title: "Updated Temporary E2E Course",
        data: { description: "Updated test-only course", curriculum: [], materials: [] },
        published: true,
        accessLevel: "free",
      },
    });
    assert.equal(updateContent.response.status, 200);
    assert.equal((await request(`/api/content/course/${freeSlug}`)).payload.item.title, "Updated Temporary E2E Course");
    assert.equal((await request(`/api/admin/content/course/${freeSlug}`, { method: "DELETE", cookie: adminCookie })).response.status, 409);

    const updatePremium = await request(`/api/admin/content/course/${premiumSlug}`, {
      method: "PUT",
      cookie: adminCookie,
      body: { title: "Updated Premium Course", data: updatedCourseData, published: true, accessLevel: "premium" },
    });
    assert.equal(updatePremium.response.status, 200);
    const premiumDetail = await request(`/api/content/course/${premiumSlug}`, { cookie: adminCookie });
    assert.equal(premiumDetail.response.status, 200);
    assert.deepEqual(premiumDetail.payload.item, {
      ...updatedCourseData,
      id: premiumSlug,
      title: "Updated Premium Course",
      accessLevel: "premium",
      updatedAt: premiumDetail.payload.item.updatedAt,
    });
    const adminCourseList = await request("/api/content/course", { cookie: adminCookie });
    assert.deepEqual(adminCourseList.payload.items.find((item) => item.id === premiumSlug), premiumDetail.payload.item);

    const userList = await request("/api/admin/users?limit=200", { cookie: adminCookie });
    assert.equal(userList.response.status, 200);
    assert.ok(userList.payload.items.some((item) => item.id === student.id));
    assert.equal((await request(`/api/admin/users/${student.id}`, { cookie: adminCookie })).response.status, 200);
    const updatedUser = await request(`/api/admin/users/${student.id}`, {
      method: "PATCH",
      cookie: adminCookie,
      body: { name: "Admin Updated E2E Student" },
    });
    assert.equal(updatedUser.response.status, 200);
    assert.equal(updatedUser.payload.user.name, "Admin Updated E2E Student");
    const selfDelete = await request(`/api/admin/users/${admin.id}`, { method: "DELETE", cookie: adminCookie });
    assert.equal(selfDelete.response.status, 409);
    assert.equal(selfDelete.payload.code, "SELF_DELETE");
    const deletePeer = await request(`/api/admin/users/${peer.id}`, { method: "DELETE", cookie: adminCookie });
    assert.equal(deletePeer.response.status, 204);
    assert.equal((await request(`/api/admin/users/${peer.id}`, { cookie: adminCookie })).response.status, 404);

    const billing = await request("/api/billing/me", { cookie: studentCookie });
    assert.equal(billing.response.status, 200);

    const logout = await request("/api/auth/logout", { method: "POST", cookie: studentCookie });
    assert.equal(logout.response.status, 204);
    assert.match(logout.response.headers.get("set-cookie") || "", /skillvexa_session=.*(?:Max-Age=0|Expires=Thu, 01 Jan 1970)/i);
    assert.equal((await request("/api/auth/me")).response.status, 401);

    await pool.query("DELETE FROM enrollments WHERE content_type = 'course' AND content_slug = ANY($1::text[])", [[freeSlug, premiumSlug]]);
    const deleteFree = await request(`/api/admin/content/course/${freeSlug}`, { method: "DELETE", cookie: adminCookie });
    assert.equal(deleteFree.response.status, 204);
    freeCourseCreated = false;
    const deletePremium = await request(`/api/admin/content/course/${premiumSlug}`, { method: "DELETE", cookie: adminCookie });
    assert.equal(deletePremium.response.status, 204);
    premiumCourseCreated = false;
    assert.equal((await request(`/api/content/course/${freeSlug}`)).response.status, 404);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeIdleConnections?.();
    });
    if (mediaIds.length) await pool.query("DELETE FROM media_assets WHERE id = ANY($1::uuid[])", [mediaIds]);
    await pool.query("DELETE FROM community_posts WHERE id = ANY($1::uuid[])", [communityPosts]);
    await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[student.id, peer.id, admin.id]]);
    if (freeCourseCreated) {
      await pool.query("DELETE FROM enrollments WHERE content_type = 'course' AND content_slug = $1", [freeSlug]);
      await pool.query("DELETE FROM content_items WHERE content_type = 'course' AND slug = $1", [freeSlug]);
    }
    if (premiumCourseCreated) {
      await pool.query("DELETE FROM enrollments WHERE content_type = 'course' AND content_slug = $1", [premiumSlug]);
      await pool.query("DELETE FROM content_items WHERE content_type = 'course' AND slug = $1", [premiumSlug]);
    }
    await pool.end();
  }
});

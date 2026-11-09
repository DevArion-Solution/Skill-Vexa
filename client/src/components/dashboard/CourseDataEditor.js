"use client";

import { useEffect, useId, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";

const field = "w-full rounded-[6px] border border-[#D5D9DF] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#2563EB]";
const button = "rounded-[6px] border border-[#D5D9DF] px-3 py-2 text-sm font-semibold hover:bg-[#F8FAFC] disabled:opacity-50";

function readList(value) {
  if (Array.isArray(value)) return value.map((item) => (
    item && typeof item === "object" ? String(item.label ?? item.name ?? "") : String(item ?? "")
  )).join("\n");
  return typeof value === "string" ? value : "";
}

function ListField({ label, value, onChange, placeholder, rows = 4 }) {
  return (
    <label className="block text-sm font-medium">{label}
      <textarea
        value={readList(value)}
        onChange={(event) => onChange(event.target.value.split("\n").map((item) => item.trim()).filter(Boolean))}
        rows={rows}
        className={`${field} mt-2`}
        placeholder={placeholder || "Enter one item per line"}
      />
    </label>
  );
}

function TextField({ label, value, onChange, placeholder, type = "text", ...props }) {
  return (
    <label className="block text-sm font-medium">{label}
      <input
        type={type}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
        className={`${field} mt-2`}
        placeholder={placeholder}
        {...props}
      />
    </label>
  );
}

function AssessmentAdminPanel({ courseType, courseSlug, items }) {
  const [records, setRecords] = useState({});
  const [gradeValues, setGradeValues] = useState({});
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState({});
  const assessmentItems = JSON.stringify(items.map(({ id, type }) => ({ id, type })));
  useEffect(() => {
    const itemList = JSON.parse(assessmentItems);
    if (!courseSlug || !itemList.length) return undefined;
    let active = true;
    Promise.all(itemList.map(async (item) => {
      const endpoint = item.type === "exercise" ? "exercises" : "exams";
      const { items: resultItems } = await apiRequest(`/api/content/${encodeURIComponent(courseType)}/${encodeURIComponent(courseSlug)}/${endpoint}/${encodeURIComponent(item.id)}/${item.type === "exercise" ? "submissions" : "attempts"}`);
      return [item.id, resultItems];
    })).then((entries) => {
      if (active) {
        setRecords(Object.fromEntries(entries));
        setErrors({});
      }
    }).catch((error) => {
      if (active) setErrors({ load: error.message });
    });
    return () => { active = false; };
  }, [courseType, courseSlug, assessmentItems]);

  async function gradeExercise(item, submissionId) {
    const key = `${item.id}:${submissionId}`;
    setSaving((state) => ({ ...state, [key]: true }));
    try {
      const { submission } = await apiRequest(`/api/admin/content/${encodeURIComponent(courseType)}/${encodeURIComponent(courseSlug)}/exercises/${encodeURIComponent(item.id)}/submissions/${encodeURIComponent(submissionId)}/grade`, {
        method: "PATCH",
        body: JSON.stringify({
          marksAwarded: Number(gradeValues[`${key}:marks`] || 0),
          feedback: gradeValues[`${key}:feedback`] || "",
        }),
      });
      setRecords((state) => ({
        ...state,
        [item.id]: (state[item.id] || []).map((record) => record.id === submissionId ? { ...record, ...submission } : record),
      }));
      setErrors((state) => ({ ...state, [key]: "" }));
    } catch (error) {
      setErrors((state) => ({ ...state, [key]: error.message }));
    } finally {
      setSaving((state) => ({ ...state, [key]: false }));
    }
  }

  async function gradeExam(item, attempt) {
    const key = `${item.id}:${attempt.id}`;
    setSaving((state) => ({ ...state, [key]: true }));
    const questionMarks = item.questions.map((question, index) => {
      const value = gradeValues[`${key}:q${index}`];
      if (value !== undefined) return Number(value || 0);
      if (question.type === "short_answer") return 0;
      const correct = question.type === "true_false"
        ? attempt.answers[index] === question.answer
        : attempt.answers[index] === Number(question.answer);
      return correct ? Number(question.marks) : 0;
    });
    try {
      const { attempt: graded } = await apiRequest(`/api/admin/content/${encodeURIComponent(courseType)}/${encodeURIComponent(courseSlug)}/exams/${encodeURIComponent(item.id)}/attempts/${encodeURIComponent(attempt.id)}/grade`, {
        method: "PATCH",
        body: JSON.stringify({ questionMarks, feedback: gradeValues[`${key}:feedback`] || "" }),
      });
      setRecords((state) => ({
        ...state,
        [item.id]: (state[item.id] || []).map((record) => record.id === attempt.id ? { ...record, ...graded } : record),
      }));
      setErrors((state) => ({ ...state, [key]: "" }));
    } catch (error) {
      setErrors((state) => ({ ...state, [key]: error.message }));
    } finally {
      setSaving((state) => ({ ...state, [key]: false }));
    }
  }

  if (!items.length) return null;
  return (
    <section className="space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">Assessment review</p>
        <h3 className="mt-1 text-base font-semibold text-[#0F172A]">Learner submissions and exam attempts</h3>
      </div>
      {!courseSlug ? <p className="text-xs text-[#748190]">Save the course before learner work can be reviewed.</p> : null}
      {errors.load ? <p role="alert" className="text-sm text-red-700">{errors.load}</p> : null}
      {items.map((item) => (
        <div key={item.id} className="space-y-3 rounded-md bg-[#F8FAFC] p-3">
          <h4 className="text-sm font-semibold">{item.title} · {item.type === "exercise" ? "Exercise submissions" : "Exam attempts"}</h4>
          {(records[item.id] || []).length ? (records[item.id] || []).map((record) => {
            const key = `${item.id}:${record.id}`;
            return (
              <article key={record.id} className="space-y-2 rounded-md border border-[#E5E7EB] bg-white p-3 text-xs">
                <p className="font-semibold">{record.learner || "Learner"} · {record.status} · {new Date(record.submittedAt).toLocaleString()}</p>
                {item.type === "exercise" ? (
                  <>
                    {record.text ? <p className="whitespace-pre-wrap">{record.text}</p> : null}
                    {record.attachment ? <a href={record.attachment.url} target="_blank" rel="noreferrer" className="text-[#2563EB] underline">{record.attachment.fileName}</a> : null}
                    <div className="grid gap-2 sm:grid-cols-2">
                      <TextField label={`Marks (max ${item.maximumMarks})`} type="number" min="0" max={item.maximumMarks} step="0.01" value={gradeValues[`${key}:marks`] ?? record.marksAwarded ?? ""} onChange={(value) => setGradeValues((state) => ({ ...state, [`${key}:marks`]: value }))} />
                      <TextField label="Feedback" value={gradeValues[`${key}:feedback`] ?? record.feedback ?? ""} onChange={(value) => setGradeValues((state) => ({ ...state, [`${key}:feedback`]: value }))} />
                    </div>
                    <button type="button" disabled={saving[key]} onClick={() => gradeExercise(item, record.id)} className={button}>{saving[key] ? "Saving…" : "Save grade"}</button>
                  </>
                ) : (
                  <>
                    <p>
                      {record.status === "in_progress"
                        ? "Learner is taking this exam."
                        : `Score: ${record.score}/${record.totalMarks}${record.passed === null ? " · Pending grading" : record.passed ? " · Passed" : " · Not passed"}`}
                    </p>
                    {record.status !== "in_progress" ? (
                      <>
                        <ol className="space-y-2">
                          {(item.questions || []).map((question, index) => (
                            <li key={`${record.id}:${index}`}>
                              <p>{index + 1}. {question.question} · Answer: {String(record.answers?.[index] ?? "Not answered")}</p>
                              {record.status === "submitted" && question.type === "short_answer" ? (
                                <TextField label={`Marks (max ${question.marks})`} type="number" min="0" max={question.marks} step="0.01" value={gradeValues[`${key}:q${index}`] ?? ""} onChange={(value) => setGradeValues((state) => ({ ...state, [`${key}:q${index}`]: value }))} />
                              ) : null}
                            </li>
                          ))}
                        </ol>
                        {record.status === "submitted" ? (
                          <>
                            <TextField label="Feedback" value={gradeValues[`${key}:feedback`] ?? record.feedback ?? ""} onChange={(value) => setGradeValues((state) => ({ ...state, [`${key}:feedback`]: value }))} />
                            <button type="button" disabled={saving[key]} onClick={() => gradeExam(item, record)} className={button}>{saving[key] ? "Saving…" : "Finalize grade"}</button>
                          </>
                        ) : record.feedback ? <p>Feedback: {record.feedback}</p> : null}
                      </>
                    ) : null}
                  </>
                )}
                {errors[key] ? <p role="alert" className="text-red-700">{errors[key]}</p> : null}
              </article>
            );
          }) : <p className="text-xs text-[#748190]">No learner work submitted yet.</p>}
        </div>
      ))}
    </section>
  );
}

function lessonCount(sections) {
  return sections.reduce(
    (total, section) => total + (section.items || []).filter((item) => ["lesson", "reading", "quiz"].includes(item.type)).length,
    0,
  );
}

export default function CourseDataEditor({
  value,
  onChange,
  onUpload,
  onSetCourseImage,
  onRemoveMedia,
  mediaItems,
  uploadingMedia,
  mediaAction,
  canManageMedia,
  courseType,
  courseSlug,
}) {
  const [uploadLessonId, setUploadLessonId] = useState("");
  const [setAsCourseImage, setSetAsCourseImage] = useState(false);
  const [disableVideoDownload, setDisableVideoDownload] = useState(false);
  const [lessonSequence, setLessonSequence] = useState(0);
  const fileInputRef = useRef(null);
  const uploadOptionsRef = useRef(null);
  const lessonIdPrefix = useId().replaceAll(":", "");
  const sections = Array.isArray(value.curriculum)
    ? value.curriculum.map((section) => ({ ...section, items: Array.isArray(section.items) ? section.items : [] }))
    : [];
  const lessons = sections.flatMap((section) =>
    (section.items || [])
      .filter((item) => item.type === "lesson")
      .map((item) => ({ ...item, sectionTitle: section.title })),
  );
  const uploadableItems = sections.flatMap((section) => (section.items || [])
    .filter((item) => ["lesson", "exercise"].includes(item.type))
    .map((item) => ({ ...item, sectionTitle: section.title })));
  const updateField = (name, nextValue) => onChange({ ...value, [name]: nextValue });

  function chooseFile(options) {
    const input = fileInputRef.current;
    if (!input || uploadingMedia || !canManageMedia) return;
    uploadOptionsRef.current = options;
    input.accept = options.imageOnly
      ? "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
      : "image/jpeg,image/png,image/webp,video/mp4,video/webm,application/pdf,application/zip,.jpg,.jpeg,.png,.webp,.mp4,.webm,.pdf,.zip,.docx,.xlsx,.pptx,.txt";
    input.value = "";
    input.click();
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    const options = uploadOptionsRef.current;
    uploadOptionsRef.current = null;
    event.target.value = "";
    if (file && options) onUpload({ ...options, file });
  }

  function updateCurriculum(update) {
    const nextSections = update(sections).map((section, index) => ({
      ...section,
      number: section.number || index + 1,
      items: Array.isArray(section.items) ? section.items : [],
    }));
    onChange({ ...value, curriculum: nextSections, lessons: lessonCount(nextSections) });
  }

  function updateLesson(lessonId, updates) {
    updateCurriculum((currentSections) => currentSections.map((section) => ({
      ...section,
      items: section.items.map((item) => item.id === lessonId ? { ...item, ...updates } : item),
    })));
  }

  function addSection() {
    updateCurriculum((currentSections) => [
      ...currentSections,
      { number: currentSections.length + 1, title: `Section ${currentSections.length + 1}`, items: [] },
    ]);
  }

  function addLesson(sectionIndex) {
    const id = `lesson-${lessonIdPrefix}-${lessonSequence + 1}`;
    setLessonSequence((sequence) => sequence + 1);
    updateCurriculum((currentSections) => currentSections.map((section, index) =>
      index === sectionIndex
        ? { ...section, items: [...section.items, { id, type: "lesson", title: "New lesson", description: "", videoUrl: "", transcript: "", durationMinutes: 0, content: "" }] }
        : section,
    ));
  }

  function addCurriculumItem(sectionIndex, type) {
    const id = `${type}-${lessonIdPrefix}-${lessonSequence + 1}`;
    setLessonSequence((sequence) => sequence + 1);
    updateCurriculum((currentSections) => currentSections.map((section, index) =>
      index === sectionIndex
        ? {
          ...section,
          items: [...section.items, {
            id,
            type,
            title: `New ${type}`,
            ...(type === "quiz" ? { questions: [{ question: "", options: ["", ""], answer: 0, explanation: "" }] } : {}),
            ...(type === "reading" ? { content: "" } : {}),
            ...(type === "exercise" ? {
              instructions: "",
              submissionType: "text",
              maximumMarks: 100,
              passingMarks: 60,
              evaluationCriteria: [],
              resources: [],
            } : {}),
            ...(type === "exam" ? {
              instructions: "",
              durationMinutes: 60,
              passingMarks: 60,
              startAt: "",
              endAt: "",
              questions: [{ type: "mcq", question: "", options: ["", ""], answer: 0, marks: 1 }],
            } : {}),
          }],
        }
        : section,
    ));
  }

  function updateExamQuestion(itemId, questionIndex, updates) {
    updateCurriculum((currentSections) => currentSections.map((section) => ({
      ...section,
      items: section.items.map((item) => item.id !== itemId ? item : {
        ...item,
        questions: item.questions.map((question, index) => index === questionIndex ? { ...question, ...updates } : question),
      }),
    })));
  }

  function updateExamOption(itemId, questionIndex, optionIndex, text) {
    const item = sections.flatMap((section) => section.items).find((entry) => entry.id === itemId);
    const question = item?.questions?.[questionIndex];
    if (!question) return;
    updateExamQuestion(itemId, questionIndex, {
      options: question.options.map((option, index) => index === optionIndex ? text : option),
    });
  }

  function addExamQuestion(itemId) {
    updateCurriculum((currentSections) => currentSections.map((section) => ({
      ...section,
      items: section.items.map((item) => item.id === itemId ? {
        ...item,
        questions: [...(Array.isArray(item.questions) ? item.questions : []), { type: "mcq", question: "", options: ["", ""], answer: 0, marks: 1 }],
      } : item),
    })));
  }

  function removeExamQuestion(itemId, questionIndex) {
    updateCurriculum((currentSections) => currentSections.map((section) => ({
      ...section,
      items: section.items.map((item) => item.id === itemId
        ? { ...item, questions: item.questions.filter((_, index) => index !== questionIndex) }
        : item),
    })));
  }

  function addExamOption(itemId, questionIndex) {
    const item = sections.flatMap((section) => section.items).find((entry) => entry.id === itemId);
    const question = item?.questions?.[questionIndex];
    if (!question || question.options.length >= 8) return;
    updateExamQuestion(itemId, questionIndex, { options: [...question.options, ""] });
  }

  function removeExamOption(itemId, questionIndex, optionIndex) {
    const item = sections.flatMap((section) => section.items).find((entry) => entry.id === itemId);
    const question = item?.questions?.[questionIndex];
    if (!question || question.options.length <= 2) return;
    const options = question.options.filter((_, index) => index !== optionIndex);
    const answer = question.answer === optionIndex ? 0 : question.answer > optionIndex ? question.answer - 1 : question.answer;
    updateExamQuestion(itemId, questionIndex, { options, answer });
  }

  function updateQuizQuestion(itemId, questionIndex, updates) {
    updateCurriculum((currentSections) => currentSections.map((section) => ({
      ...section,
      items: section.items.map((item) => item.id !== itemId ? item : {
        ...item,
        questions: item.questions.map((question, index) => index === questionIndex ? { ...question, ...updates } : question),
      }),
    })));
  }

  function updateQuizOption(itemId, questionIndex, optionIndex, text) {
    const item = sections.flatMap((section) => section.items).find((lesson) => lesson.id === itemId);
    const question = item?.questions?.[questionIndex];
    if (!question) return;
    updateQuizQuestion(itemId, questionIndex, {
      options: question.options.map((option, index) => index === optionIndex ? text : option),
    });
  }

  function addQuizQuestion(itemId) {
    updateCurriculum((currentSections) => currentSections.map((section) => ({
      ...section,
      items: section.items.map((item) => item.id === itemId ? {
        ...item,
        questions: [...(Array.isArray(item.questions) ? item.questions : []), { question: "", options: ["", ""], answer: 0, explanation: "" }],
      } : item),
    })));
  }

  function removeQuizQuestion(itemId, questionIndex) {
    updateCurriculum((currentSections) => currentSections.map((section) => ({
      ...section,
      items: section.items.map((item) => item.id === itemId
        ? { ...item, questions: item.questions.filter((_, index) => index !== questionIndex) }
        : item),
    })));
  }

  function addQuizOption(itemId, questionIndex) {
    const item = sections.flatMap((section) => section.items).find((lesson) => lesson.id === itemId);
    const question = item?.questions?.[questionIndex];
    if (!question || question.options.length >= 8) return;
    updateQuizQuestion(itemId, questionIndex, { options: [...question.options, ""] });
  }

  function removeQuizOption(itemId, questionIndex, optionIndex) {
    const item = sections.flatMap((section) => section.items).find((lesson) => lesson.id === itemId);
    const question = item?.questions?.[questionIndex];
    if (!question || question.options.length <= 2) return;
    const options = question.options.filter((_, index) => index !== optionIndex);
    const answer = question.answer === optionIndex ? 0 : question.answer > optionIndex ? question.answer - 1 : question.answer;
    updateQuizQuestion(itemId, questionIndex, { options, answer });
  }

  function removeLesson(lessonId) {
    const nextSections = sections.map((section) => ({
      ...section,
      items: section.items.filter((item) => item.id !== lessonId),
    }));
    const materials = (Array.isArray(value.materials) ? value.materials : []).filter((material) => material.itemId !== lessonId);
    onChange({ ...value, curriculum: nextSections, lessons: lessonCount(nextSections), materials });
  }

  function removeSection(sectionIndex) {
    const removedItemIds = new Set((sections[sectionIndex]?.items || []).map((item) => item.id));
    const nextSections = sections.filter((_, index) => index !== sectionIndex);
    const materials = (Array.isArray(value.materials) ? value.materials : [])
      .filter((material) => !removedItemIds.has(material.itemId));
    onChange({ ...value, curriculum: nextSections, lessons: lessonCount(nextSections), materials });
  }

  return (
    <div className="space-y-6">
      <section className="space-y-6 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">Course setup</p>
          <h3 className="mt-1 text-base font-semibold text-[#0F172A]">Course details</h3>
          <p className="mt-1 text-sm text-[#748190]">Organize the information learners see in the catalog and on the course page.</p>
        </div>
        <section className="space-y-4">
          <h4 className="border-b border-[#EEF0F3] pb-2 text-sm font-semibold text-[#334155]">Title and introduction</h4>
          <TextField label="Course headline" value={value.headline} onChange={(next) => updateField("headline", next)} placeholder="Displayed course heading" maxLength={240} />
          <label className="block text-sm font-medium">Short description
            <textarea value={value.description || ""} onChange={(event) => updateField("description", event.target.value)} rows={3} maxLength={2000} className={`${field} mt-2`} placeholder="Shown on the course listing and detail page." />
          </label>
          <label className="block text-sm font-medium">Hero description
            <textarea value={value.heroDescription || ""} onChange={(event) => updateField("heroDescription", event.target.value)} rows={3} maxLength={4000} className={`${field} mt-2`} placeholder="Course introduction shown at the top of the detail page." />
          </label>
        </section>
        <section className="space-y-4">
          <h4 className="border-b border-[#EEF0F3] pb-2 text-sm font-semibold text-[#334155]">Level and classification</h4>
          <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">Course length
            <input value={value.duration || ""} onChange={(event) => updateField("duration", event.target.value)} maxLength={80} className={`${field} mt-2`} placeholder="e.g. 4 weeks" />
          </label>
          <label className="block text-sm font-medium">Difficulty
            <select value={value.difficulty || ""} onChange={(event) => updateField("difficulty", event.target.value)} className={`${field} mt-2`}>
              <option value="">Choose level</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </label>
          <label className="block text-sm font-medium">Topic
            <input value={value.topic || ""} onChange={(event) => updateField("topic", event.target.value)} maxLength={100} className={`${field} mt-2`} placeholder="e.g. Web development" />
          </label>
          <label className="block text-sm font-medium">Main technology
            <input value={value.technology || ""} onChange={(event) => updateField("technology", event.target.value)} maxLength={100} className={`${field} mt-2`} placeholder="e.g. HTML and CSS" />
          </label>
          <TextField label="Duration filter group" value={value.durationBand} onChange={(next) => updateField("durationBand", next)} placeholder="e.g. 1-2 hours" maxLength={80} />
          <TextField label="Career track" value={value.track} onChange={(next) => updateField("track", next)} placeholder="e.g. Data" maxLength={100} />
          </div>
        </section>
        <section className="space-y-4">
          <h4 className="border-b border-[#EEF0F3] pb-2 text-sm font-semibold text-[#334155]">Course statistics</h4>
          <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Rating (out of 5)" type="number" value={value.rating} onChange={(next) => updateField("rating", next)} min="0" max="5" step="0.1" />
          <TextField label="Review count" type="number" value={value.reviewCount ?? (typeof value.reviews !== "object" ? value.reviews : "")} onChange={(next) => updateField("reviewCount", next)} min="0" step="1" />
          <TextField label="Learners count / display label" value={value.learners} onChange={(next) => updateField("learners", next)} placeholder="e.g. 2500" maxLength={80} />
          <TextField label="Enrolled learners display" value={value.enrolled} onChange={(next) => updateField("enrolled", next)} placeholder="e.g. 2,500 learners enrolled" maxLength={120} />
          <TextField label="Lessons count" type="number" value={value.lessons} onChange={(next) => updateField("lessons", next)} min="0" step="1" />
          </div>
        </section>
        <section className="space-y-4">
          <h4 className="border-b border-[#EEF0F3] pb-2 text-sm font-semibold text-[#334155]">Course imagery and badges</h4>
          <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Course cover image URL" value={value.image} onChange={(next) => updateField("image", next)} placeholder="Upload a cover image below or enter a URL" maxLength={2000} />
          <TextField label="Course preview image URL" value={value.previewImage} onChange={(next) => updateField("previewImage", next)} placeholder="Optional preview image URL" maxLength={2000} />
          <TextField label="Badge label" value={value.badge?.label} onChange={(next) => updateField("badge", { ...(value.badge || {}), label: next })} placeholder="Optional course badge" maxLength={80} />
          <label className="block text-sm font-medium">Badge style
            <select value={value.badge?.variant || ""} onChange={(event) => updateField("badge", { ...(value.badge || {}), variant: event.target.value })} className={`${field} mt-2`}>
              <option value="">No style</option>
              <option value="bestseller">Bestseller</option>
              <option value="trending">Trending</option>
            </select>
          </label>
          </div>
          <label className="flex min-h-11 items-center gap-3 rounded-md bg-[#F8FAFC] px-3 text-sm font-medium"><input type="checkbox" checked={value.isNew === true} onChange={(event) => updateField("isNew", event.target.checked)} className="h-4 w-4 accent-[#2563EB]" />Mark as new</label>
          <ListField label="Badge tags" value={value.tags} onChange={(next) => updateField("tags", next)} placeholder="Enter one tag per line" rows={2} />
        </section>
        <section className="space-y-4">
          <h4 className="border-b border-[#EEF0F3] pb-2 text-sm font-semibold text-[#334155]">Audience and instructors</h4>
          <div className="grid gap-4 sm:grid-cols-2">
            <ListField label="Languages" value={value.languages} onChange={(next) => updateField("languages", next)} placeholder={"English\nUrdu\nHindi"} rows={3} />
            <ListField label="Instructors" value={value.instructors} onChange={(next) => updateField("instructors", next)} placeholder="Enter one instructor name per line" rows={3} />
            <ListField label="Career tracks" value={value.tracks} onChange={(next) => updateField("tracks", next)} placeholder="Enter one career track per line" rows={3} />
          </div>
        </section>
      </section>

      <section className="space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">Course content</p>
          <h3 className="mt-1 text-base font-semibold text-[#0F172A]">Overview and learning outcomes</h3>
        </div>
        <ListField label="Course overview paragraphs" value={value.overviewParagraphs} onChange={(next) => updateField("overviewParagraphs", next)} placeholder="Enter one paragraph per line" rows={6} />
        <div className="grid gap-4 sm:grid-cols-2">
          <ListField label="What You'll Learn" value={value.learnItems} onChange={(next) => updateField("learnItems", next)} placeholder="Enter one learning outcome per line" rows={5} />
          <ListField label="Topics" value={value.topics} onChange={(next) => updateField("topics", next)} placeholder="Enter one topic per line" rows={4} />
        </div>
      </section>

      <section className="space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">Recognition</p>
          <h3 className="mt-1 text-base font-semibold text-[#0F172A]">Accreditation and delivery</h3>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="CPE credits" value={value.cpeCredits} onChange={(next) => updateField("cpeCredits", next)} placeholder="e.g. 6" maxLength={40} />
          <TextField label="Field of study" value={value.fieldOfStudy} onChange={(next) => updateField("fieldOfStudy", next)} maxLength={120} />
          <TextField label="Delivery method" value={value.deliveryMethod} onChange={(next) => updateField("deliveryMethod", next)} maxLength={120} />
          <TextField label="Accreditation name / status" value={value.accreditation} onChange={(next) => updateField("accreditation", next)} placeholder="e.g. CPE-accredited certificate" maxLength={180} />
        </div>
      </section>

      <section className="space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">People</p>
          <h3 className="mt-1 text-base font-semibold text-[#0F172A]">Instructor profile</h3>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Instructor name" value={value.instructor?.name} onChange={(next) => updateField("instructor", { ...(value.instructor || {}), name: next })} maxLength={160} />
          <TextField label="First name" value={value.instructor?.firstName} onChange={(next) => updateField("instructor", { ...(value.instructor || {}), firstName: next })} maxLength={80} />
          <TextField label="Role / credentials" value={value.instructor?.role} onChange={(next) => updateField("instructor", { ...(value.instructor || {}), role: next })} maxLength={240} />
          <TextField label="Profile image URL" value={value.instructor?.image} onChange={(next) => updateField("instructor", { ...(value.instructor || {}), image: next })} maxLength={2000} />
          <TextField label="LinkedIn URL" value={value.instructor?.linkedin} onChange={(next) => updateField("instructor", { ...(value.instructor || {}), linkedin: next })} maxLength={2000} />
        </div>
      </section>

      <section className="space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">Learner recognition</p>
          <h3 className="mt-1 text-base font-semibold text-[#0F172A]">Certificate details</h3>
        </div>
        <TextField label="Certificate section heading" value={value.certificates?.heading} onChange={(next) => updateField("certificates", { ...(value.certificates || {}), heading: next })} maxLength={180} />
        <ListField label="Certificate and accreditation details" value={value.certificates?.paragraphs} onChange={(next) => updateField("certificates", { ...(value.certificates || {}), paragraphs: next })} placeholder="Enter one paragraph per line" rows={4} />
        <ListField label="Certificate image URLs" value={value.certificates?.images} onChange={(next) => updateField("certificates", { ...(value.certificates || {}), images: next })} placeholder="Enter one image URL per line" rows={2} />
      </section>

      <section className="space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">Learner journey</p>
            <h3 className="mt-1 text-base font-semibold text-[#0F172A]">How It Works</h3>
          </div>
          <button type="button" onClick={() => updateField("howItWorks", { ...(value.howItWorks || {}), tabs: [...(value.howItWorks?.tabs || []), { id: `step-${(value.howItWorks?.tabs || []).length + 1}`, label: "", title: "", body: "", image: "" }] })} className={button}>+ Add step</button>
        </div>
        <TextField label="Section heading" value={value.howItWorks?.heading} onChange={(next) => updateField("howItWorks", { ...(value.howItWorks || {}), heading: next })} maxLength={180} />
        {(Array.isArray(value.howItWorks?.tabs) ? value.howItWorks.tabs : []).map((tab, index) => (
          <div key={tab.id || index} className="space-y-4 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-4">
            <div className="flex items-end gap-3">
              <TextField label="Step label" value={tab.label} onChange={(next) => updateField("howItWorks", { ...value.howItWorks, tabs: value.howItWorks.tabs.map((item, itemIndex) => itemIndex === index ? { ...item, label: next } : item) })} maxLength={80} />
              <button type="button" onClick={() => updateField("howItWorks", { ...value.howItWorks, tabs: value.howItWorks.tabs.filter((_, itemIndex) => itemIndex !== index) })} className="mb-0.5 min-h-11 shrink-0 rounded border border-red-200 px-3 py-2 text-xs text-red-700">Remove</button>
            </div>
            <TextField label="Step title" value={tab.title} onChange={(next) => updateField("howItWorks", { ...value.howItWorks, tabs: value.howItWorks.tabs.map((item, itemIndex) => itemIndex === index ? { ...item, title: next } : item) })} maxLength={180} />
            <label className="block text-sm font-medium">Step description
              <textarea value={tab.body || ""} onChange={(event) => updateField("howItWorks", { ...value.howItWorks, tabs: value.howItWorks.tabs.map((item, itemIndex) => itemIndex === index ? { ...item, body: event.target.value } : item) })} rows={3} maxLength={2000} className={`${field} mt-2`} />
            </label>
            <TextField label="Step image URL" value={tab.image} onChange={(next) => updateField("howItWorks", { ...value.howItWorks, tabs: value.howItWorks.tabs.map((item, itemIndex) => itemIndex === index ? { ...item, image: next } : item) })} maxLength={2000} />
          </div>
        ))}
      </section>

      <section className="space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">Social proof</p>
            <h3 className="mt-1 text-base font-semibold text-[#0F172A]">Student reviews</h3>
          </div>
          <button type="button" onClick={() => updateField("studentReviews", [...(Array.isArray(value.studentReviews) ? value.studentReviews : []), { name: "", role: "", body: "", rating: "", image: "" }])} className={button}>+ Add review</button>
        </div>
        {(Array.isArray(value.studentReviews) ? value.studentReviews : []).map((review, index) => (
          <div key={review.id || index} className="space-y-4 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Learner name" value={review.name} onChange={(next) => updateField("studentReviews", value.studentReviews.map((item, itemIndex) => itemIndex === index ? { ...item, name: next } : item))} maxLength={120} />
              <TextField label="Role" value={review.role} onChange={(next) => updateField("studentReviews", value.studentReviews.map((item, itemIndex) => itemIndex === index ? { ...item, role: next } : item))} maxLength={160} />
              <TextField label="Rating" type="number" value={review.rating} onChange={(next) => updateField("studentReviews", value.studentReviews.map((item, itemIndex) => itemIndex === index ? { ...item, rating: next } : item))} min="0" max="5" step="0.1" />
              <TextField label="Learner image URL" value={review.image} onChange={(next) => updateField("studentReviews", value.studentReviews.map((item, itemIndex) => itemIndex === index ? { ...item, image: next } : item))} maxLength={2000} />
            </div>
            <label className="block text-sm font-medium">Review
              <textarea value={review.body || ""} onChange={(event) => updateField("studentReviews", value.studentReviews.map((item, itemIndex) => itemIndex === index ? { ...item, body: event.target.value } : item))} rows={3} maxLength={4000} className={`${field} mt-2`} />
            </label>
            <button type="button" onClick={() => updateField("studentReviews", value.studentReviews.filter((_, itemIndex) => itemIndex !== index))} className="rounded border border-red-200 px-3 py-2 text-xs text-red-700">Remove review</button>
          </div>
        ))}
      </section>

      <section className="space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">Course cover image</h3>
            <p className="mt-1 text-xs text-[#748190]">
              {value.image ? "A cover image is set." : "Choose an image to show on the course card."}
            </p>
            {!canManageMedia ? <p className="mt-1 text-xs text-[#748190]">Save your course changes before uploading.</p> : null}
          </div>
          <button type="button" disabled={uploadingMedia || !canManageMedia} onClick={() => chooseFile({ imageOnly: true, setCourseImage: true })} className={button}>
            {uploadingMedia ? "Uploading…" : value.image ? "Replace cover image" : "Choose cover image"}
          </button>
        </div>
      </section>

      <section className="space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">Learning content</p>
            <h3 className="mt-1 text-base font-semibold text-[#0F172A]">Sections and lessons</h3>
            <p className="mt-1 text-sm text-[#748190]">{lessons.length} lesson{lessons.length === 1 ? "" : "s"} · Organize the course into sections, then add learning activities.</p>
          </div>
          <button type="button" onClick={addSection} className={button}>+ Add section</button>
        </div>
        <TextField label="Curriculum introduction" value={value.curriculumIntro} onChange={(next) => updateField("curriculumIntro", next)} placeholder="Text shown above curriculum items" maxLength={2000} />
        {sections.length ? sections.map((section, sectionIndex) => (
          <div key={`${section.number}-${sectionIndex}`} className="space-y-5 rounded-lg border border-[#DDE5EF] bg-[#F8FAFC] p-4 sm:p-5">
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-[220px] flex-1 text-sm font-medium">Section {sectionIndex + 1} title
                <input aria-label={`Section ${sectionIndex + 1} name`} value={section.title || ""} onChange={(event) => updateCurriculum((current) => current.map((item, index) => index === sectionIndex ? { ...item, title: event.target.value } : item))} maxLength={180} className={`${field} mt-2 font-semibold`} />
              </label>
              <button type="button" aria-label="Remove section" onClick={() => removeSection(sectionIndex)} className="mb-0.5 min-h-11 shrink-0 rounded border border-red-200 px-3 py-2 text-sm text-red-700">Remove section</button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium">Section duration (optional)
                <input aria-label={`Section ${sectionIndex + 1} duration`} value={section.duration || ""} onChange={(event) => updateCurriculum((current) => current.map((item, index) => index === sectionIndex ? { ...item, duration: event.target.value } : item))} maxLength={80} className={`${field} mt-2`} placeholder="e.g. 45 minutes" />
              </label>
              <label className="block text-sm font-medium">Section description (optional)
                <input aria-label={`Section ${sectionIndex + 1} description`} value={section.description || ""} onChange={(event) => updateCurriculum((current) => current.map((item, index) => index === sectionIndex ? { ...item, description: event.target.value } : item))} maxLength={500} className={`${field} mt-2`} placeholder="Briefly describe this section" />
              </label>
            </div>
            {(section.items || []).map((lesson, lessonIndex) => (
              <div key={lesson.id} className="space-y-4 rounded-lg border border-[#E2E8F0] bg-white p-4 sm:p-5">
                <div className="flex items-center gap-3 border-b border-[#EEF0F3] pb-3">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">{lesson.type || "lesson"} {lessonIndex + 1}</span>
                  <button type="button" onClick={() => removeLesson(lesson.id)} className="ml-auto rounded-md px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50">Remove item</button>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium">Item type
                  <select value={lesson.type || "lesson"} onChange={(event) => {
                    const type = event.target.value;
                    updateLesson(lesson.id, {
                      type,
                      ...(type === "quiz" && !Array.isArray(lesson.questions) ? { questions: [{ question: "", options: ["", ""], answer: 0, explanation: "" }] } : {}),
                      ...(type === "reading" && typeof lesson.content !== "string" ? { content: "" } : {}),
                      ...(type === "exercise" ? {
                        instructions: lesson.instructions || "",
                        submissionType: lesson.submissionType || "text",
                        maximumMarks: lesson.maximumMarks ?? 100,
                        passingMarks: lesson.passingMarks ?? 60,
                        evaluationCriteria: Array.isArray(lesson.evaluationCriteria) ? lesson.evaluationCriteria : [],
                        resources: Array.isArray(lesson.resources) ? lesson.resources : [],
                      } : {}),
                      ...(type === "exam" ? {
                        instructions: lesson.instructions || "",
                        durationMinutes: lesson.durationMinutes ?? 60,
                        passingMarks: lesson.passingMarks ?? 60,
                        startAt: lesson.startAt || "",
                        endAt: lesson.endAt || "",
                        questions: Array.isArray(lesson.questions) && lesson.questions.length
                          ? lesson.questions
                          : [{ type: "mcq", question: "", options: ["", ""], answer: 0, marks: 1 }],
                      } : {}),
                    });
                  }} className={`${field} mt-2`}>
                    <option value="lesson">Video lesson</option>
                    <option value="reading">Reading / notes</option>
                    <option value="quiz">Quiz</option>
                    <option value="exercise">Exercise</option>
                    <option value="exam">Exam</option>
                    <option value="practice">Practice</option>
                  </select>
                </label>
                <label className="block text-sm font-medium">Item title
                  <input value={lesson.title || ""} onChange={(event) => updateLesson(lesson.id, { title: event.target.value })} maxLength={180} className={`${field} mt-2`} placeholder="e.g. Build your first web page" />
                </label>
                </div>
                <label className="block text-sm font-medium">Description (optional)
                  <textarea value={lesson.description || ""} onChange={(event) => updateLesson(lesson.id, { description: event.target.value })} rows={2} maxLength={2000} className={`${field} mt-2`} placeholder="Describe this learning item." />
                </label>
                {lesson.type === "lesson" ? (
                  <section className="space-y-4 rounded-lg bg-[#F8FAFC] p-4">
                    <h4 className="text-sm font-semibold text-[#334155]">Video lesson content</h4>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <TextField label="Duration (minutes)" type="number" min="0" step="1" value={lesson.durationMinutes ?? ""} onChange={(next) => updateLesson(lesson.id, { durationMinutes: next === "" ? "" : Number(next) })} />
                      <TextField label="Video URL (optional)" value={lesson.videoUrl} onChange={(next) => updateLesson(lesson.id, { videoUrl: next })} type="url" placeholder="Paste an existing video URL" />
                    </div>
                    <label className="block text-sm font-medium">Transcript (optional)
                      <textarea value={lesson.transcript || ""} onChange={(event) => updateLesson(lesson.id, { transcript: event.target.value })} rows={4} maxLength={20_000} className={`${field} mt-2`} placeholder="Add a transcript for this video." />
                    </label>
                    <label className="block text-sm font-medium">Lesson content (optional)
                      <textarea value={lesson.content || ""} onChange={(event) => updateLesson(lesson.id, { content: event.target.value })} rows={5} maxLength={20_000} className={`${field} mt-2`} placeholder="Add lesson text or supporting content." />
                    </label>
                  </section>
                ) : null}
                {lesson.type === "reading" ? (
                  <label className="block text-sm font-medium">Reading notes
                    <textarea value={lesson.content || ""} onChange={(event) => updateLesson(lesson.id, { content: event.target.value })} rows={8} maxLength={20_000} className={`${field} mt-2`} placeholder="Write the reading or lesson notes learners should see." />
                  </label>
                ) : null}
                {lesson.type === "quiz" ? (
                  <section className="space-y-4 rounded-lg bg-[#F8FAFC] p-4">
                    <div>
                      <h4 className="text-sm font-semibold text-[#334155]">Quiz questions and answer choices</h4>
                      <p className="mt-1 text-xs text-[#748190]">Add each question, its answer choices, and the correct answer.</p>
                    </div>
                    {(Array.isArray(lesson.questions) ? lesson.questions : []).map((question, questionIndex) => (
                      <div key={`${lesson.id}-question-${questionIndex}`} className="space-y-4 rounded-lg border border-[#E2E8F0] bg-white p-4">
                        <div className="flex items-center">
                          <span className="text-xs font-semibold">Question {questionIndex + 1}</span>
                          <button type="button" onClick={() => removeQuizQuestion(lesson.id, questionIndex)} className="ml-auto text-xs font-semibold text-red-700">Remove question</button>
                        </div>
                        <textarea aria-label={`Question ${questionIndex + 1}`} value={question.question || ""} onChange={(event) => updateQuizQuestion(lesson.id, questionIndex, { question: event.target.value })} rows={2} maxLength={1000} required className={field} placeholder="Enter the question" />
                        <div className="space-y-3">
                          {(question.options || []).map((option, optionIndex) => (
                            <div key={`${lesson.id}-${questionIndex}-option-${optionIndex}`} className="flex items-center gap-3">
                              <input aria-label={`Question ${questionIndex + 1} answer choice ${optionIndex + 1}`} value={option} onChange={(event) => updateQuizOption(lesson.id, questionIndex, optionIndex, event.target.value)} maxLength={500} required className={field} placeholder={`Choice ${optionIndex + 1}`} />
                              <button type="button" aria-label={`Remove choice ${optionIndex + 1}`} onClick={() => removeQuizOption(lesson.id, questionIndex, optionIndex)} disabled={question.options.length <= 2} className="text-xs text-red-700 disabled:opacity-40">Remove</button>
                            </div>
                          ))}
                          <button type="button" onClick={() => addQuizOption(lesson.id, questionIndex)} disabled={(question.options || []).length >= 8} className="text-xs font-semibold text-[#2563EB] disabled:opacity-40">+ Add answer choice</button>
                        </div>
                        <label className="block text-sm font-medium">Correct answer
                          <select value={question.answer ?? 0} onChange={(event) => updateQuizQuestion(lesson.id, questionIndex, { answer: Number(event.target.value) })} className={`${field} mt-2`}>
                            {(question.options || []).map((option, optionIndex) => <option key={optionIndex} value={optionIndex}>{option || `Choice ${optionIndex + 1}`}</option>)}
                          </select>
                        </label>
                        <label className="block text-sm font-medium">Answer explanation (optional)
                          <textarea value={question.explanation || ""} onChange={(event) => updateQuizQuestion(lesson.id, questionIndex, { explanation: event.target.value })} rows={2} maxLength={2000} className={`${field} mt-2`} placeholder="Explain why this answer is correct." />
                        </label>
                      </div>
                    ))}
                    <button type="button" onClick={() => addQuizQuestion(lesson.id)} className={button}>+ Add question</button>
                  </section>
                ) : null}
                {lesson.type === "exercise" ? (
                  <section className="space-y-4 rounded-lg bg-[#F8FAFC] p-4">
                    <div>
                      <h4 className="text-sm font-semibold text-[#334155]">Exercise settings</h4>
                      <p className="mt-1 text-xs text-[#748190]">Define instructions, allowed submissions, grading, and resources.</p>
                    </div>
                    <label className="block text-sm font-medium">Instructions
                      <textarea value={lesson.instructions || ""} onChange={(event) => updateLesson(lesson.id, { instructions: event.target.value })} rows={4} maxLength={10_000} required className={`${field} mt-2`} placeholder="Explain what learners must do and how to submit their work." />
                    </label>
                    <label className="block text-sm font-medium">Submission type
                      <select value={lesson.submissionType || "text"} onChange={(event) => updateLesson(lesson.id, { submissionType: event.target.value })} className={`${field} mt-2`}>
                        <option value="text">Text response</option>
                        <option value="file">File upload</option>
                        <option value="text_file">Text and file upload</option>
                      </select>
                    </label>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <TextField label="Maximum marks" type="number" min="1" step="0.01" value={lesson.maximumMarks ?? ""} onChange={(next) => updateLesson(lesson.id, { maximumMarks: next === "" ? "" : Number(next) })} required />
                      <TextField label="Passing marks" type="number" min="0" step="0.01" value={lesson.passingMarks ?? ""} onChange={(next) => updateLesson(lesson.id, { passingMarks: next === "" ? "" : Number(next) })} required />
                      <TextField label="Deadline (optional)" type="datetime-local" value={lesson.deadline ? new Date(lesson.deadline).toISOString().slice(0, 16) : ""} onChange={(next) => updateLesson(lesson.id, { deadline: next ? new Date(next).toISOString() : "" })} />
                    </div>
                    <ListField label="Evaluation criteria" value={lesson.evaluationCriteria} onChange={(next) => updateLesson(lesson.id, { evaluationCriteria: next })} placeholder="Enter one rubric criterion per line" rows={3} />
                    <ListField label="Resource URLs (one per line)" value={lesson.resources} onChange={(next) => updateLesson(lesson.id, { resources: next })} placeholder="https://example.com/resource.pdf" rows={3} />
                  </section>
                ) : null}
                {lesson.type === "exam" ? (
                  <section className="space-y-4 rounded-lg bg-[#F8FAFC] p-4">
                    <div>
                      <h4 className="text-sm font-semibold text-[#334155]">Exam configuration</h4>
                      <p className="mt-1 text-xs text-[#748190]">Set access timing and grading rules, then build the question bank.</p>
                    </div>
                    <label className="block text-sm font-medium">Instructions
                      <textarea value={lesson.instructions || ""} onChange={(event) => updateLesson(lesson.id, { instructions: event.target.value })} rows={3} maxLength={10_000} required className={`${field} mt-2`} placeholder="Instructions shown before and during the exam." />
                    </label>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <TextField label="Duration (minutes)" type="number" min="1" step="1" value={lesson.durationMinutes ?? ""} onChange={(next) => updateLesson(lesson.id, { durationMinutes: next === "" ? "" : Number(next) })} required />
                      <TextField label="Passing marks" type="number" min="0" step="0.01" value={lesson.passingMarks ?? ""} onChange={(next) => updateLesson(lesson.id, { passingMarks: next === "" ? "" : Number(next) })} required />
                      <TextField label="Start date (optional)" type="datetime-local" value={lesson.startAt ? new Date(lesson.startAt).toISOString().slice(0, 16) : ""} onChange={(next) => updateLesson(lesson.id, { startAt: next ? new Date(next).toISOString() : "" })} />
                      <TextField label="End date (optional)" type="datetime-local" value={lesson.endAt ? new Date(lesson.endAt).toISOString().slice(0, 16) : ""} onChange={(next) => updateLesson(lesson.id, { endAt: next ? new Date(next).toISOString() : "" })} />
                    </div>
                    {(Array.isArray(lesson.questions) ? lesson.questions : []).map((question, questionIndex) => (
                      <div key={`${lesson.id}-exam-question-${questionIndex}`} className="space-y-4 rounded-lg border border-[#E2E8F0] bg-white p-4">
                        <div className="flex items-center">
                          <span className="text-xs font-semibold">Question {questionIndex + 1}</span>
                          <button type="button" onClick={() => removeExamQuestion(lesson.id, questionIndex)} className="ml-auto text-xs font-semibold text-red-700">Remove question</button>
                        </div>
                        <label className="block text-sm font-medium">Question type
                          <select value={question.type || "mcq"} onChange={(event) => updateExamQuestion(lesson.id, questionIndex, {
                            type: event.target.value,
                            ...(event.target.value === "mcq" ? { options: ["", ""], answer: 0 } : {}),
                            ...(event.target.value === "true_false" ? { answer: true } : {}),
                            ...(event.target.value === "short_answer" ? { answer: "" } : {}),
                          })} className={`${field} mt-2`}>
                            <option value="mcq">Multiple choice</option>
                            <option value="true_false">True / false</option>
                            <option value="short_answer">Short answer</option>
                          </select>
                        </label>
                        <textarea aria-label={`Exam question ${questionIndex + 1}`} value={question.question || ""} onChange={(event) => updateExamQuestion(lesson.id, questionIndex, { question: event.target.value })} rows={2} maxLength={2000} required className={field} placeholder="Enter the question" />
                        {question.type === "mcq" ? (
                          <>
                            {(question.options || []).map((option, optionIndex) => (
                              <div key={`${lesson.id}-exam-${questionIndex}-option-${optionIndex}`} className="flex items-center gap-2">
                                <input aria-label={`Exam question ${questionIndex + 1} choice ${optionIndex + 1}`} value={option} onChange={(event) => updateExamOption(lesson.id, questionIndex, optionIndex, event.target.value)} maxLength={500} required className={field} placeholder={`Choice ${optionIndex + 1}`} />
                                <button type="button" onClick={() => removeExamOption(lesson.id, questionIndex, optionIndex)} disabled={question.options.length <= 2} className="text-xs text-red-700 disabled:opacity-40">Remove</button>
                              </div>
                            ))}
                            <button type="button" onClick={() => addExamOption(lesson.id, questionIndex)} disabled={(question.options || []).length >= 8} className="text-xs font-semibold text-[#2563EB] disabled:opacity-40">+ Add choice</button>
                            <label className="block text-sm font-medium">Correct answer
                              <select value={question.answer ?? 0} onChange={(event) => updateExamQuestion(lesson.id, questionIndex, { answer: Number(event.target.value) })} className={`${field} mt-2`}>
                                {(question.options || []).map((option, optionIndex) => <option key={optionIndex} value={optionIndex}>{option || `Choice ${optionIndex + 1}`}</option>)}
                              </select>
                            </label>
                          </>
                        ) : question.type === "true_false" ? (
                          <label className="block text-sm font-medium">Correct answer
                            <select value={String(question.answer ?? true)} onChange={(event) => updateExamQuestion(lesson.id, questionIndex, { answer: event.target.value === "true" })} className={`${field} mt-2`}>
                              <option value="true">True</option><option value="false">False</option>
                            </select>
                          </label>
                        ) : (
                          <label className="block text-sm font-medium">Expected answer (for manual grading)
                            <input value={question.answer || ""} onChange={(event) => updateExamQuestion(lesson.id, questionIndex, { answer: event.target.value })} maxLength={500} className={`${field} mt-2`} placeholder="Reference answer for grader" />
                          </label>
                        )}
                        <TextField label="Marks for this question" type="number" min="0.01" step="0.01" value={question.marks ?? 1} onChange={(next) => updateExamQuestion(lesson.id, questionIndex, { marks: next === "" ? "" : Number(next) })} required />
                      </div>
                    ))}
                    <p className="text-xs text-[#545C69]">Total marks: {(lesson.questions || []).reduce((total, question) => total + (Number(question.marks) || 0), 0)}</p>
                    <button type="button" onClick={() => addExamQuestion(lesson.id)} className={button}>+ Add exam question</button>
                  </section>
                ) : null}
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => addLesson(sectionIndex)} className={button}>+ Add video lesson</button>
              <button type="button" onClick={() => addCurriculumItem(sectionIndex, "reading")} className={button}>+ Add reading</button>
              <button type="button" onClick={() => addCurriculumItem(sectionIndex, "quiz")} className={button}>+ Add quiz</button>
              <button type="button" onClick={() => addCurriculumItem(sectionIndex, "exercise")} className={button}>+ Add exercise</button>
              <button type="button" onClick={() => addCurriculumItem(sectionIndex, "exam")} className={button}>+ Add exam</button>
            </div>
          </div>
        )) : (
          <p className="rounded-md bg-[#F8FAFC] p-3 text-sm text-[#748190]">No sections yet. Add a section to start building the course.</p>
        )}
      </section>

      <AssessmentAdminPanel
        courseType={courseType}
        courseSlug={courseSlug}
        items={sections.flatMap((section) => section.items).filter((item) => ["exercise", "exam"].includes(item.type))}
      />

      <section className="space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">Course resources</p>
          <h3 className="mt-1 text-base font-semibold text-[#0F172A]">Videos and learning files</h3>
          <p className="mt-1 text-sm text-[#748190]">Videos, images, and documents upload straight to Cloudinary. Your Cloudinary plan sets its upload limits; large videos may take longer.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-sm font-medium">Attach upload to a lesson (optional)
            <select value={uploadLessonId} onChange={(event) => setUploadLessonId(event.target.value)} className={`${field} mt-2`}>
              <option value="">General course material</option>
              {uploadableItems.map((item) => <option key={item.id} value={item.id}>{item.sectionTitle} — {item.title}</option>)}
            </select>
          </label>
          <div className="space-y-3">
            <label className="flex min-h-11 items-center gap-3 rounded-md bg-[#F8FAFC] px-3 text-sm">
              <input type="checkbox" checked={setAsCourseImage} onChange={(event) => setSetAsCourseImage(event.target.checked)} className="h-4 w-4 accent-[#2563EB]" />
              Use an uploaded image as the course cover
            </label>
            <label className="flex items-start gap-3 rounded-md bg-[#F8FAFC] px-3 py-3 text-sm">
              <input type="checkbox" checked={disableVideoDownload} onChange={(event) => setDisableVideoDownload(event.target.checked)} className="mt-0.5 h-4 w-4 accent-[#2563EB]" />
              <span>
                Disable video download controls for this upload
                <span className="mt-1 block text-xs leading-5 text-[#748190]">This hides download controls and links in the course player; it cannot prevent someone from capturing a video delivered to their browser.</span>
              </span>
            </label>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={uploadingMedia || !canManageMedia} onClick={() => chooseFile({
            itemId: uploadLessonId,
            setCourseImage: setAsCourseImage,
            disableDownload: disableVideoDownload,
          })} className={button}>
            {uploadingMedia ? "Uploading…" : "Choose video or file"}
          </button>
          {!canManageMedia ? <p className="text-xs text-[#748190]">Save your course changes before uploading or removing files.</p> : null}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,application/pdf,application/zip,.jpg,.jpeg,.png,.webp,.mp4,.webm,.pdf,.zip,.docx,.xlsx,.pptx,.txt"
          className="hidden"
          onChange={handleFileChange}
        />
        {mediaItems.length ? (
          <ul className="divide-y divide-[#EEF0F3]">
            {mediaItems.map((asset) => (
              <li key={asset.id || asset.url} className="flex flex-wrap items-center gap-2 py-2 text-xs">
                <a href={asset.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-medium text-[#2563EB]">{asset.fileName || "Course file"}</a>
                {asset.itemId ? <span className="text-[#748190]">Item resource</span> : null}
                {asset.mimeType?.startsWith("image/") ? (
                  <button type="button" disabled={!canManageMedia || mediaAction === asset.id} onClick={() => onSetCourseImage(asset)} className="rounded border border-[#D5D9DF] px-2 py-1 disabled:opacity-50">
                    {mediaAction === asset.id ? "Saving…" : "Set as cover"}
                  </button>
                ) : null}
                <button type="button" disabled={!canManageMedia || mediaAction === asset.id} onClick={() => onRemoveMedia(asset)} className="rounded border border-red-200 px-2 py-1 text-red-700 disabled:opacity-50">
                  {mediaAction === asset.id ? "Removing…" : "Remove"}
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="text-xs text-[#748190]">No files uploaded yet.</p>}
      </section>
    </div>
  );
}

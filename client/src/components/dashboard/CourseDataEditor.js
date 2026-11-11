"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { apiRequest } from "@/lib/api";
import CourseAssessmentEditor from "@/components/dashboard/CourseAssessmentEditor";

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

function DetailImageField({ label, value, onChange, onUpload, uploadingMedia, disabled, alt }) {
  const imageSrc = typeof value === "string" && (
    value.startsWith("/") || /^https?:\/\/[^/\s]+/i.test(value)
  ) ? value : "";

  return (
    <div className="space-y-2">
      <TextField label={`${label} URL`} value={value} onChange={onChange} placeholder="Paste an image URL" maxLength={2000} />
      <button type="button" disabled={uploadingMedia || disabled} onClick={onUpload} className={button}>
        {uploadingMedia ? "Uploading…" : "Upload Image"}
      </button>
      <div className="relative h-32 overflow-hidden rounded-md border border-[#D5D9DF] bg-[#F1F5F9]">
        {imageSrc ? (
          <Image src={imageSrc} alt={alt} fill unoptimized sizes="320px" className="object-contain" />
        ) : <p className="absolute inset-0 grid place-items-center text-xs text-[#748190]">Image preview</p>}
      </div>
    </div>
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
      const endpoint = item.type === "exercise" ? "exercises" : item.type === "quiz" ? "quizzes" : "exams";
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
          <h4 className="text-sm font-semibold">{item.title} · {item.type === "exercise" ? "Exercise submissions" : item.type === "quiz" ? "Quiz attempts" : "Exam attempts"}</h4>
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
                ) : item.type === "quiz" ? (
                  <p>Score: {record.score}/{record.totalQuestions} · {record.passed ? "Passed" : "Not passed"}</p>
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
  title,
  onTitleChange,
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
  const [uploadItemBySection, setUploadItemBySection] = useState({});
  const [setAsCourseImage, setSetAsCourseImage] = useState(false);
  const [disableVideoDownload, setDisableVideoDownload] = useState(false);
  const [lessonSequence, setLessonSequence] = useState(0);
  const [assessmentEditor, setAssessmentEditor] = useState(null);
  const fileInputRef = useRef(null);
  const uploadOptionsRef = useRef(null);
  const lessonIdPrefix = useId().replaceAll(":", "");
  const sections = Array.isArray(value.curriculum)
    ? value.curriculum.map((section, index) => ({
      ...section,
      id: section.id || `section-${index + 1}`,
      items: Array.isArray(section.items) ? section.items : [],
    }))
    : [];
  const lessons = sections.flatMap((section) =>
    (section.items || [])
      .filter((item) => item.type === "lesson")
      .map((item) => ({ ...item, sectionId: section.id, sectionTitle: section.title })),
  );
  const materials = Array.isArray(value.materials) ? value.materials : [];
  const completionPolicy = value.courseCompletion || {};
  const courseWideMaterials = materials.filter((material) => !material.sectionId && !material.itemId);
  const imagePreview = typeof value.image === "string" && (
    value.image.startsWith("/") || /^https?:\/\/[^/\s]+/i.test(value.image)
  ) ? value.image : "";
  const certificateImages = Array.isArray(value.certificates?.images) ? value.certificates.images : [];
  const howTabs = Array.isArray(value.howItWorks?.tabs) ? value.howItWorks.tabs : [];
  const studentReviews = Array.isArray(value.studentReviews) ? value.studentReviews : [];
  const updateField = (name, nextValue) => onChange({ ...value, [name]: nextValue });
  const sectionIds = new Set(sections.map((section) => section.id));
  const learningItemIds = new Set(sections.flatMap((section) => section.items.map((item) => item.id)));
  const unassignedMaterials = materials.filter((material) =>
    (material.sectionId && !sectionIds.has(material.sectionId)) ||
    (!material.sectionId && material.itemId && !learningItemIds.has(material.itemId)),
  );
  const learningItemLabels = {
    lesson: "Video lesson",
    reading: "Reading",
    quiz: "Quiz",
    exercise: "Exercise / assignment",
    exam: "Exam",
    practice: "Practice",
  };

  function renderMediaAssets(assets) {
    if (!assets.length) return <p className="text-xs text-[#748190]">No files in this group yet.</p>;
    return (
      <ul className="divide-y divide-[#EEF0F3]">
        {assets.map((asset) => (
          <li key={asset.id || asset.url} className="flex flex-wrap items-center gap-2 py-2 text-xs">
            <a href={asset.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-medium text-[#2563EB]">{asset.fileName || "Course file"}</a>
            {asset.mimeType?.startsWith("video/") || asset.resourceType === "video" ? <span className="text-[#748190]">Video</span> : null}
            {asset.mimeType === "application/pdf" || asset.fileName?.toLowerCase().endsWith(".pdf") ? <span className="text-[#748190]">PDF</span> : null}
            {asset.id ? (
              <label className="inline-flex items-center gap-1.5 whitespace-nowrap text-[#475569]">
                <input type="checkbox" checked={asset.requiredForCompletion === true} onChange={(event) => updateField("materials", materials.map((material) => material.id === asset.id
                  ? { ...material, requiredForCompletion: event.target.checked }
                  : material))} className="accent-[#2563EB]" />
                Required
              </label>
            ) : null}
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
    );
  }

  function chooseFile(options) {
    const input = fileInputRef.current;
    if (!input || uploadingMedia || (courseSlug && !canManageMedia)) return;
    uploadOptionsRef.current = options;
    input.accept = options.videoOnly
      ? "video/mp4,video/webm,.mp4,.webm"
      : options.imageOnly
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
      id: section.id || `section-${index + 1}`,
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
    const id = `section-${lessonIdPrefix}-${lessonSequence + 1}`;
    setLessonSequence((sequence) => sequence + 1);
    updateCurriculum((currentSections) => [
      ...currentSections,
      { id, number: currentSections.length + 1, title: `Section ${currentSections.length + 1}`, items: [] },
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
    if (type === "quiz" || type === "exercise") {
      setAssessmentEditor({
        sectionIndex,
        isNew: true,
        item: {
          id,
          type,
          title: `New ${type}`,
          requiredForCompletion: true,
          ...(type === "quiz" ? {
            passingPercent: 60,
            questions: [{ question: "", options: ["", ""], answer: 0, explanation: "" }],
          } : {
            instructions: "",
            submissionType: "text",
            maximumMarks: 100,
            passingMarks: 60,
            evaluationCriteria: [],
            resources: [],
          }),
        },
      });
      return;
    }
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

  function saveAssessment(item) {
    const { sectionIndex, isNew } = assessmentEditor;
    updateCurriculum((currentSections) => currentSections.map((section, index) => {
      if (index !== sectionIndex) return section;
      const items = isNew
        ? [...section.items, item]
        : section.items.map((current) => current.id === item.id ? item : current);
      return { ...section, items };
    }));
    setAssessmentEditor(null);
  }

  function openAssessmentEditor(sectionIndex, item) {
    setAssessmentEditor({ sectionIndex, isNew: false, item });
  }

  function deleteAssessment() {
    const { sectionIndex, item } = assessmentEditor;
    const nextSections = sections.map((section, index) => (
      index === sectionIndex
        ? { ...section, items: section.items.filter((current) => current.id !== item.id) }
        : section
    )).map((section, index) => ({ ...section, number: index + 1 }));
    onChange({
      ...value,
      materials: (Array.isArray(value.materials) ? value.materials : []).map((material) => material.itemId === item.id
        ? { ...material, itemId: "", sectionId: sections[sectionIndex]?.id || material.sectionId }
        : material),
      curriculum: nextSections,
      lessons: lessonCount(nextSections),
    });
    setAssessmentEditor(null);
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
    const parentSection = sections.find((section) => section.items.some((item) => item.id === lessonId));
    const nextSections = sections.map((section) => ({
      ...section,
      items: section.items.filter((item) => item.id !== lessonId),
    }));
    const nextMaterials = materials.map((material) => {
      if (material.itemId !== lessonId) return material;
      const sectionMaterial = { ...material };
      delete sectionMaterial.itemId;
      return { ...sectionMaterial, ...(material.sectionId || !parentSection ? {} : { sectionId: parentSection.id }) };
    });
    onChange({ ...value, curriculum: nextSections, lessons: lessonCount(nextSections), materials: nextMaterials });
  }

  function removeSection(sectionIndex) {
    const removedSection = sections[sectionIndex];
    const removedItemIds = new Set((removedSection?.items || []).map((item) => item.id));
    const nextSections = sections.filter((_, index) => index !== sectionIndex);
    const nextMaterials = materials.map((material) => {
      if (material.sectionId !== removedSection?.id && !removedItemIds.has(material.itemId)) return material;
      const courseMaterial = { ...material };
      delete courseMaterial.itemId;
      delete courseMaterial.sectionId;
      return courseMaterial;
    });
    onChange({ ...value, curriculum: nextSections, lessons: lessonCount(nextSections), materials: nextMaterials });
  }

  return (
    <div className="space-y-6">
      <section className="space-y-6 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">1. Course card fields</p>
          <h3 className="mt-1 text-base font-semibold text-[#0F172A]">Course card details</h3>
          <p className="mt-1 text-sm text-[#748190]">These values appear on the course catalog card.</p>
        </div>
        <section className="space-y-4">
          <h4 className="border-b border-[#EEF0F3] pb-2 text-sm font-semibold text-[#334155]">Title and description</h4>
          <TextField label="Course title" value={title} onChange={onTitleChange} placeholder="Displayed course title" maxLength={240} required />
          <label className="block text-sm font-medium">Short description
            <textarea value={value.description || ""} onChange={(event) => updateField("description", event.target.value)} rows={3} maxLength={2000} className={`${field} mt-2`} placeholder="Shown on the course listing and detail page." />
          </label>
        </section>
        <section className="space-y-4">
          <h4 className="border-b border-[#EEF0F3] pb-2 text-sm font-semibold text-[#334155]">Course cover image</h4>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(240px,0.8fr)]">
            <div className="space-y-3">
              <TextField label="Image URL" value={value.image} onChange={(next) => updateField("image", next)} placeholder="Paste an image URL" maxLength={2000} />
              <button type="button" disabled={uploadingMedia || (Boolean(courseSlug) && !canManageMedia)} onClick={() => chooseFile({ imageOnly: true, setCourseImage: true })} className={button}>
                {uploadingMedia ? "Uploading…" : "Upload Image"}
              </button>
              {!courseSlug ? <p className="text-xs text-[#748190]">Uploading will create this course and attach the image.</p> : null}
            </div>
            <div className="relative aspect-[16/9] overflow-hidden rounded-md border border-[#D5D9DF] bg-[#F1F5F9]">
              {imagePreview ? (
                <Image src={imagePreview} alt={`${title || "Course"} cover preview`} fill unoptimized sizes="(max-width: 1024px) 100vw, 360px" className="object-contain" />
              ) : <p className="absolute inset-0 grid place-items-center text-sm text-[#748190]">Image preview</p>}
            </div>
          </div>
        </section>
        <section className="space-y-4">
          <h4 className="border-b border-[#EEF0F3] pb-2 text-sm font-semibold text-[#334155]">Rating, learners and course length</h4>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Rating (out of 5)" type="number" value={value.rating} onChange={(next) => updateField("rating", next)} min="0" max="5" step="0.1" />
            <TextField label="Learners count / display label" value={value.learners} onChange={(next) => updateField("learners", next)} placeholder="e.g. 2500" maxLength={80} />
            <TextField label="Course duration" value={value.duration} onChange={(next) => updateField("duration", next)} placeholder="e.g. 13h 15m" maxLength={80} />
            <TextField label="Lessons count" type="number" value={value.lessons} onChange={(next) => updateField("lessons", next)} min="0" step="1" />
          </div>
        </section>
        <section>
          <label className="flex min-h-11 items-center gap-3 rounded-md bg-[#F8FAFC] px-3 text-sm font-medium"><input type="checkbox" checked={value.isNew === true} onChange={(event) => updateField("isNew", event.target.checked)} className="h-4 w-4 accent-[#2563EB]" />Mark as new</label>
        </section>
      </section>

      <section className="space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">2. Course detail page fields</p>
          <h3 className="mt-1 text-base font-semibold text-[#0F172A]">Page introduction and course facts</h3>
        </div>
        <TextField label="Detail page headline" value={value.headline} onChange={(next) => updateField("headline", next)} placeholder="Main heading on the detail page" maxLength={240} />
        <label className="block text-sm font-medium">Hero description
          <textarea value={value.heroDescription || ""} onChange={(event) => updateField("heroDescription", event.target.value)} rows={3} maxLength={4000} className={`${field} mt-2`} placeholder="Course introduction shown at the top of the detail page." />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <ListField label="Hero tags" value={value.tags} onChange={(next) => updateField("tags", next.map((tag) => typeof tag === "string" ? tag : tag.label).filter(Boolean))} placeholder="Enter one tag per line" rows={3} />
          <ListField label="Instructor names in introduction" value={value.instructors} onChange={(next) => updateField("instructors", next)} placeholder="Enter one name per line" rows={3} />
          <ListField label="Languages shown on page" value={value.languages} onChange={(next) => updateField("languages", next)} placeholder="Enter one language per line" rows={3} />
          <TextField label="Review count" type="number" value={value.reviewCount ?? (typeof value.reviews !== "object" ? value.reviews : "")} onChange={(next) => updateField("reviewCount", next)} min="0" step="1" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">Skill level
            <select value={value.difficulty || ""} onChange={(event) => updateField("difficulty", event.target.value)} className={`${field} mt-2`}>
              <option value="">Choose level</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </label>
          <TextField label="CPE credits" value={value.cpeCredits} onChange={(next) => updateField("cpeCredits", next)} placeholder="e.g. 6" maxLength={40} />
          <TextField label="Field of study" value={value.fieldOfStudy} onChange={(next) => updateField("fieldOfStudy", next)} maxLength={120} />
          <TextField label="Delivery method" value={value.deliveryMethod} onChange={(next) => updateField("deliveryMethod", next)} maxLength={120} />
          <TextField label="Accreditation" value={typeof value.accreditation === "string" ? value.accreditation : value.accreditation?.name} onChange={(next) => updateField("accreditation", next)} placeholder="Certificate or accreditation name" maxLength={180} />
        </div>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(240px,0.8fr)]">
          <DetailImageField
            label="Course preview image"
            value={value.previewImage}
            onChange={(next) => updateField("previewImage", next)}
            onUpload={() => chooseFile({ imageOnly: true, imagePath: ["previewImage"] })}
            uploadingMedia={uploadingMedia}
            disabled={Boolean(courseSlug) && !canManageMedia}
            alt={`${title || "Course"} preview`}
          />
          <p className="self-center rounded-md bg-[#F8FAFC] p-4 text-sm text-[#636363]">The main course image is shared with the course card and remains managed in Course Card Fields.</p>
        </div>
        <ListField label="Course overview paragraphs" value={value.overviewParagraphs} onChange={(next) => updateField("overviewParagraphs", next)} placeholder="Enter one paragraph per line" rows={6} />
        <div className="grid gap-4 sm:grid-cols-2">
          <ListField label="What You'll Learn" value={value.learnItems} onChange={(next) => updateField("learnItems", next)} placeholder="Enter one learning outcome per line" rows={5} />
          <ListField label="Topics" value={value.topics} onChange={(next) => updateField("topics", next)} placeholder="Enter one topic per line" rows={4} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Instructor name" value={value.instructor?.name} onChange={(next) => updateField("instructor", { ...(value.instructor || {}), name: next })} maxLength={160} />
          <TextField label="First name" value={value.instructor?.firstName} onChange={(next) => updateField("instructor", { ...(value.instructor || {}), firstName: next })} maxLength={80} />
          <TextField label="Role / credentials" value={value.instructor?.role} onChange={(next) => updateField("instructor", { ...(value.instructor || {}), role: next })} maxLength={240} />
          <TextField label="LinkedIn URL" value={value.instructor?.linkedin} onChange={(next) => updateField("instructor", { ...(value.instructor || {}), linkedin: next })} maxLength={2000} />
        </div>
        <DetailImageField
          label="Instructor profile image"
          value={value.instructor?.image}
          onChange={(next) => updateField("instructor", { ...(value.instructor || {}), image: next })}
          onUpload={() => chooseFile({ imageOnly: true, imagePath: ["instructor", "image"] })}
          uploadingMedia={uploadingMedia}
          disabled={Boolean(courseSlug) && !canManageMedia}
          alt={value.instructor?.name || "Course instructor"}
        />
        <TextField label="Certificate section heading" value={value.certificates?.heading} onChange={(next) => updateField("certificates", { ...(value.certificates || {}), heading: next })} maxLength={180} />
        <ListField label="Certificate and accreditation details" value={value.certificates?.paragraphs} onChange={(next) => updateField("certificates", { ...(value.certificates || {}), paragraphs: next })} placeholder="Enter one paragraph per line" rows={4} />
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1].map((imageIndex) => (
            <DetailImageField
              key={imageIndex}
              label={`Certificate image ${imageIndex + 1}`}
              value={certificateImages[imageIndex]}
              onChange={(next) => updateField("certificates", {
                ...(value.certificates || {}),
                images: Array.from({ length: Math.max(2, certificateImages.length) }, (_, index) => index === imageIndex ? next : certificateImages[index] || ""),
              })}
              onUpload={() => chooseFile({ imageOnly: true, imagePath: ["certificates", "images", imageIndex] })}
              uploadingMedia={uploadingMedia}
              disabled={Boolean(courseSlug) && !canManageMedia}
              alt={`Course certificate ${imageIndex + 1}`}
            />
          ))}
        </div>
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
        {howTabs.map((tab, index) => (
          <div key={tab.id || index} className="space-y-4 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-4">
            <div className="flex items-end gap-3">
              <TextField label="Step label" value={tab.label} onChange={(next) => updateField("howItWorks", { ...value.howItWorks, tabs: howTabs.map((item, itemIndex) => itemIndex === index ? { ...item, label: next } : item) })} maxLength={80} />
              <button type="button" onClick={() => updateField("howItWorks", { ...value.howItWorks, tabs: howTabs.filter((_, itemIndex) => itemIndex !== index) })} className="mb-0.5 min-h-11 shrink-0 rounded border border-red-200 px-3 py-2 text-xs text-red-700">Remove</button>
            </div>
            <TextField label="Step title" value={tab.title} onChange={(next) => updateField("howItWorks", { ...value.howItWorks, tabs: howTabs.map((item, itemIndex) => itemIndex === index ? { ...item, title: next } : item) })} maxLength={180} />
            <label className="block text-sm font-medium">Step description
              <textarea value={tab.body || ""} onChange={(event) => updateField("howItWorks", { ...value.howItWorks, tabs: howTabs.map((item, itemIndex) => itemIndex === index ? { ...item, body: event.target.value } : item) })} rows={3} maxLength={2000} className={`${field} mt-2`} />
            </label>
            <DetailImageField
              label="Step image"
              value={tab.image}
              onChange={(next) => updateField("howItWorks", { ...value.howItWorks, tabs: howTabs.map((item, itemIndex) => itemIndex === index ? { ...item, image: next } : item) })}
              onUpload={() => chooseFile({ imageOnly: true, imagePath: ["howItWorks", "tabs", index, "image"] })}
              uploadingMedia={uploadingMedia}
              disabled={Boolean(courseSlug) && !canManageMedia}
              alt={tab.title || `How it works step ${index + 1}`}
            />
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
        {studentReviews.map((review, index) => (
          <div key={review.id || index} className="space-y-4 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Learner name" value={review.name} onChange={(next) => updateField("studentReviews", studentReviews.map((item, itemIndex) => itemIndex === index ? { ...item, name: next } : item))} maxLength={120} />
              <TextField label="Role" value={review.role} onChange={(next) => updateField("studentReviews", studentReviews.map((item, itemIndex) => itemIndex === index ? { ...item, role: next } : item))} maxLength={160} />
              <TextField label="Rating" type="number" value={review.rating} onChange={(next) => updateField("studentReviews", studentReviews.map((item, itemIndex) => itemIndex === index ? { ...item, rating: next } : item))} min="0" max="5" step="0.1" />
            </div>
            <label className="block text-sm font-medium">Review
              <textarea value={review.body || ""} onChange={(event) => updateField("studentReviews", studentReviews.map((item, itemIndex) => itemIndex === index ? { ...item, body: event.target.value } : item))} rows={3} maxLength={4000} className={`${field} mt-2`} />
            </label>
            <DetailImageField
              label="Learner image"
              value={review.image}
              onChange={(next) => updateField("studentReviews", studentReviews.map((item, itemIndex) => itemIndex === index ? { ...item, image: next } : item))}
              onUpload={() => chooseFile({ imageOnly: true, imagePath: ["studentReviews", index, "image"] })}
              uploadingMedia={uploadingMedia}
              disabled={Boolean(courseSlug) && !canManageMedia}
              alt={review.name || "Course learner"}
            />
            <button type="button" onClick={() => updateField("studentReviews", studentReviews.filter((_, itemIndex) => itemIndex !== index))} className="rounded border border-red-200 px-3 py-2 text-xs text-red-700">Remove review</button>
          </div>
        ))}
      </section>

      <section className="space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">3. Learning content</p>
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
                {["quiz", "exercise"].includes(lesson.type) ? (
                  <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                    <div>
                      <p className="text-sm font-semibold text-[#0F172A]">{lesson.type === "quiz" ? "Quiz" : "Exercise"} content</p>
                      <p className="mt-1 text-xs text-[#748190]">
                        {lesson.type === "quiz" ? `${lesson.questions?.length || 0} question(s) · Pass mark ${lesson.passingPercent ?? 60}%` : `${lesson.submissionType || "text"} submission · Pass mark ${lesson.passingMarks ?? 60}/${lesson.maximumMarks ?? 100}`}
                      </p>
                    </div>
                    <button type="button" onClick={() => openAssessmentEditor(sectionIndex, lesson)} className={button}>Edit {lesson.type}</button>
                  </section>
                ) : null}
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={lesson.requiredForCompletion !== false} onChange={(event) => updateLesson(lesson.id, { requiredForCompletion: event.target.checked })} className="accent-[#2563EB]" />
                  Required for course completion
                </label>
                {lesson.type === "lesson" ? (
                  <section className="space-y-4 rounded-lg bg-[#F8FAFC] p-4">
                    <h4 className="text-sm font-semibold text-[#334155]">Video lesson content</h4>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <TextField label="Duration (minutes)" type="number" min="0" step="1" value={lesson.durationMinutes ?? ""} onChange={(next) => updateLesson(lesson.id, { durationMinutes: next === "" ? "" : Number(next) })} />
                      <TextField label="Video URL (optional)" value={lesson.videoUrl} onChange={(next) => updateLesson(lesson.id, { videoUrl: next })} type="url" placeholder="Paste an existing video URL" />
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={uploadingMedia || !canManageMedia}
                        onClick={() => chooseFile({
                          itemId: lesson.id,
                          sectionId: lesson.sectionId,
                          videoOnly: true,
                          disableDownload: disableVideoDownload,
                        })}
                        className={button}
                      >
                        {uploadingMedia ? "Uploading…" : "Upload video from device"}
                      </button>
                      <span className="text-xs text-[#748190]">MP4 or WebM · uploaded video is linked to this lesson.</span>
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
                  <section className="hidden space-y-4 rounded-lg bg-[#F8FAFC] p-4">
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
                  <section className="hidden space-y-4 rounded-lg bg-[#F8FAFC] p-4">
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
              <button type="button" onClick={() => addCurriculumItem(sectionIndex, "exercise")} className={button}>+ Add exercise / assignment</button>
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
        items={canManageMedia ? sections.flatMap((section) => section.items).filter((item) => ["quiz", "exercise", "exam"].includes(item.type)) : []}
      />

      <section className="space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-6">
        <div className="border-b border-[#EEF0F3] pb-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">Course resources</p>
          <h3 className="mt-1 text-base font-semibold text-[#0F172A]">Resources by course section</h3>
          <p className="mt-1 text-sm text-[#748190]">Upload video lessons, PDFs, and supporting files directly to Cloudinary, then keep each file with its section or learning activity.</p>
        </div>
        <section className="grid gap-4 rounded-lg border border-[#DDE5EF] bg-[#F8FAFC] p-4 sm:grid-cols-2">
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" checked={completionPolicy.certificateEnabled !== false} onChange={(event) => updateField("courseCompletion", { ...completionPolicy, certificateEnabled: event.target.checked })} className="mt-0.5 h-4 w-4 accent-[#2563EB]" />
            <span><b>Issue a certificate on completion</b><span className="mt-1 block text-xs text-[#748190]">Learners must complete required activities and resources and pass required assessments.</span></span>
          </label>
          <label className="block text-sm font-medium">Minimum overall assessment score (%)
            <input type="number" min="0" max="100" step="1" value={completionPolicy.minimumAssessmentPercent ?? 60} onChange={(event) => updateField("courseCompletion", { ...completionPolicy, minimumAssessmentPercent: Number(event.target.value) })} className={`${field} mt-2 max-w-xs`} />
            <span className="mt-1 block text-xs font-normal text-[#748190]">Applied to combined marks for required quizzes, exams, and graded exercises.</span>
          </label>
        </section>
        <div className="grid gap-3 sm:grid-cols-2">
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
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,application/pdf,application/zip,.jpg,.jpeg,.png,.webp,.mp4,.webm,.pdf,.zip,.docx,.xlsx,.pptx,.txt"
          className="hidden"
          onChange={handleFileChange}
        />
        {sections.length ? sections.map((section, sectionIndex) => {
          const uploadTargetItemId = section.items.some((item) => item.id === uploadItemBySection[section.id])
            ? uploadItemBySection[section.id]
            : "";
          const sectionMaterials = materials.filter((material) =>
            material.sectionId === section.id ||
            (!material.sectionId && material.itemId && section.items.some((item) => item.id === material.itemId)),
          );
          const sectionOnlyMaterials = sectionMaterials.filter((material) => !material.itemId);
          const itemMaterials = section.items
            .map((item) => ({ item, assets: sectionMaterials.filter((material) => material.itemId === item.id) }))
            .filter(({ assets }) => assets.length);
          const knownItemMaterials = new Set(itemMaterials.flatMap(({ assets }) => assets));
          const otherSectionMaterials = sectionMaterials.filter((material) => material.itemId && !knownItemMaterials.has(material));
          return (
            <section key={section.id} className="space-y-4 rounded-lg border border-[#DDE5EF] bg-[#F8FAFC] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">Section {sectionIndex + 1}</p>
                  <h4 className="mt-1 text-sm font-semibold text-[#0F172A]">{section.title || `Section ${sectionIndex + 1}`}</h4>
                </div>
                <button
                  type="button"
                  disabled={uploadingMedia || !canManageMedia}
                  onClick={() => chooseFile({
                    sectionId: section.id,
                    itemId: uploadTargetItemId,
                    setCourseImage: setAsCourseImage,
                    disableDownload: disableVideoDownload,
                  })}
                  className={button}
                >
                  {uploadingMedia ? "Uploading…" : `Upload to ${section.title || `Section ${sectionIndex + 1}`}`}
                </button>
              </div>
              <label className="block text-sm font-medium">Attach to a learning activity (optional)
                <select
                  value={uploadTargetItemId}
                  onChange={(event) => setUploadItemBySection((current) => ({ ...current, [section.id]: event.target.value }))}
                  className={`${field} mt-2`}
                >
                  <option value="">Section resources (available throughout this section)</option>
                  {section.items.map((item) => (
                    <option key={item.id} value={item.id}>{learningItemLabels[item.type] || item.type || "Learning item"}: {item.title}</option>
                  ))}
                </select>
              </label>
              <div className="space-y-3">
                <div className="rounded-md border border-[#E2E8F0] bg-white p-3">
                  <p className="mb-1 text-xs font-semibold text-[#334155]">Section-wide resources</p>
                  {renderMediaAssets(sectionOnlyMaterials)}
                </div>
                {itemMaterials.map(({ item, assets }) => (
                  <div key={item.id} className="rounded-md border border-[#E2E8F0] bg-white p-3">
                    <p className="mb-1 text-xs font-semibold text-[#334155]">{learningItemLabels[item.type] || item.type}: {item.title}</p>
                    {renderMediaAssets(assets)}
                  </div>
                ))}
                {otherSectionMaterials.length ? (
                  <div className="rounded-md border border-[#E2E8F0] bg-white p-3">
                    <p className="mb-1 text-xs font-semibold text-[#334155]">Other resources in this section</p>
                    {renderMediaAssets(otherSectionMaterials)}
                  </div>
                ) : null}
              </div>
            </section>
          );
        }) : <p className="rounded-md bg-[#F8FAFC] p-3 text-sm text-[#748190]">Add a course section before uploading section resources.</p>}
        <section className="space-y-3 rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-[#0F172A]">Course-wide resources</h4>
              <p className="mt-1 text-xs text-[#748190]">For materials that intentionally apply to the whole course, including previously uploaded unassigned files.</p>
            </div>
            <button type="button" disabled={uploadingMedia || !canManageMedia} onClick={() => chooseFile({
              setCourseImage: setAsCourseImage,
              disableDownload: disableVideoDownload,
            })} className={button}>
              {uploadingMedia ? "Uploading…" : "Upload course-wide file"}
            </button>
          </div>
          {renderMediaAssets([...courseWideMaterials, ...unassignedMaterials])}
        </section>
        {!canManageMedia ? <p className="text-xs text-[#748190]">Save your course changes before uploading or removing files.</p> : null}
      </section>
      {assessmentEditor ? (
        <CourseAssessmentEditor
          key={assessmentEditor.item.id}
          item={assessmentEditor.item}
          sectionTitle={sections[assessmentEditor.sectionIndex]?.title || `Section ${assessmentEditor.sectionIndex + 1}`}
          isNew={assessmentEditor.isNew}
          onBack={() => setAssessmentEditor(null)}
          onSave={saveAssessment}
          onDelete={assessmentEditor.isNew ? () => setAssessmentEditor(null) : deleteAssessment}
        />
      ) : null}
    </div>
  );
}

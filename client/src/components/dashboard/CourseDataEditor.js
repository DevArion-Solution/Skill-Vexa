"use client";

import { useId, useRef, useState } from "react";

const field = "w-full rounded-[6px] border border-[#D5D9DF] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#2563EB]";
const button = "rounded-[6px] border border-[#D5D9DF] px-3 py-2 text-sm font-semibold hover:bg-[#F8FAFC] disabled:opacity-50";

function lessonCount(sections) {
  return sections.reduce(
    (total, section) => total + (section.items || []).filter((item) => item.type === "lesson").length,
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
        ? { ...section, items: [...section.items, { id, type: "lesson", title: "New lesson", transcript: "" }] }
        : section,
    ));
  }

  function removeLesson(lessonId) {
    const nextSections = sections.map((section) => ({
      ...section,
      items: section.items.filter((item) => item.id !== lessonId),
    }));
    const materials = (Array.isArray(value.materials) ? value.materials : []).map((material) => {
      if (material.itemId !== lessonId) return material;
      const courseMaterial = { ...material };
      delete courseMaterial.itemId;
      return courseMaterial;
    });
    onChange({ ...value, curriculum: nextSections, lessons: lessonCount(nextSections), materials });
  }

  function removeSection(sectionIndex) {
    const removedLessonIds = new Set((sections[sectionIndex]?.items || [])
      .filter((item) => item.type === "lesson")
      .map((item) => item.id));
    const nextSections = sections.filter((_, index) => index !== sectionIndex);
    const materials = (Array.isArray(value.materials) ? value.materials : []).map((material) => {
      if (!removedLessonIds.has(material.itemId)) return material;
      const courseMaterial = { ...material };
      delete courseMaterial.itemId;
      return courseMaterial;
    });
    onChange({ ...value, curriculum: nextSections, lessons: lessonCount(nextSections), materials });
  }

  return (
    <div className="space-y-5">
      <section className="space-y-3 rounded-lg border border-[#E5E7EB] p-4">
        <h3 className="text-sm font-semibold">Course details</h3>
        <label className="block text-sm font-medium">Short description
          <textarea value={value.description || ""} onChange={(event) => updateField("description", event.target.value)} rows={3} maxLength={2000} className={`${field} mt-2`} placeholder="What will learners learn in this course?" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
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
        </div>
      </section>

      <section className="space-y-3 rounded-lg border border-[#E5E7EB] p-4">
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

      <section className="space-y-4 rounded-lg border border-[#E5E7EB] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">Sections and lessons</h3>
            <p className="mt-1 text-xs text-[#748190]">{lessons.length} lesson{lessons.length === 1 ? "" : "s"} · Add a section, then add lessons inside it.</p>
          </div>
          <button type="button" onClick={addSection} className={button}>+ Add section</button>
        </div>
        {sections.length ? sections.map((section, sectionIndex) => (
          <div key={`${section.number}-${sectionIndex}`} className="space-y-3 rounded-md bg-[#F8FAFC] p-3">
            <div className="flex items-center gap-2">
              <input aria-label={`Section ${sectionIndex + 1} name`} value={section.title || ""} onChange={(event) => updateCurriculum((current) => current.map((item, index) => index === sectionIndex ? { ...item, title: event.target.value } : item))} maxLength={180} className={`${field} font-semibold`} />
              <button type="button" aria-label="Remove section" onClick={() => removeSection(sectionIndex)} className="rounded border border-red-200 px-3 py-2 text-sm text-red-700">Remove</button>
            </div>
            {(section.items || []).filter((item) => item.type === "lesson").map((lesson, lessonIndex) => (
              <div key={lesson.id} className="space-y-2 rounded-md border border-[#E5E7EB] bg-white p-3">
                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-xs text-[#748190]">Lesson {lessonIndex + 1}</span>
                  <button type="button" onClick={() => removeLesson(lesson.id)} className="ml-auto text-xs font-semibold text-red-700">Remove lesson</button>
                </div>
                <label className="block text-xs font-medium">Lesson title
                  <input value={lesson.title || ""} onChange={(event) => updateLesson(lesson.id, { title: event.target.value })} maxLength={180} className={`${field} mt-1.5`} placeholder="e.g. Build your first web page" />
                </label>
                <label className="block text-xs font-medium">Lesson notes or transcript (optional)
                  <textarea value={lesson.transcript || ""} onChange={(event) => updateLesson(lesson.id, { transcript: event.target.value })} rows={3} maxLength={20_000} className={`${field} mt-1.5`} placeholder="Add notes learners can read alongside the video." />
                </label>
                <label className="block text-xs font-medium">Video link (optional)
                  <input value={lesson.videoUrl || ""} onChange={(event) => updateLesson(lesson.id, { videoUrl: event.target.value })} type="url" className={`${field} mt-1.5`} placeholder="Paste an existing video URL, or upload a video below." />
                </label>
              </div>
            ))}
            <button type="button" onClick={() => addLesson(sectionIndex)} className={button}>+ Add lesson</button>
          </div>
        )) : (
          <p className="rounded-md bg-[#F8FAFC] p-3 text-sm text-[#748190]">No sections yet. Add a section to start building the course.</p>
        )}
      </section>

      <section className="space-y-3 rounded-lg border border-[#E5E7EB] p-4">
        <div>
          <h3 className="text-sm font-semibold">Videos and learning files</h3>
          <p className="mt-1 text-xs text-[#748190]">Videos, images, and documents upload straight to Cloudinary. Your Cloudinary plan sets its upload limits; large videos may take longer.</p>
        </div>
        <label className="block text-xs font-medium">Attach this upload to a lesson (optional)
          <select value={uploadLessonId} onChange={(event) => setUploadLessonId(event.target.value)} className={`${field} mt-1.5`}>
            <option value="">General course material</option>
            {lessons.map((lesson) => <option key={lesson.id} value={lesson.id}>{lesson.sectionTitle} — {lesson.title}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={setAsCourseImage} onChange={(event) => setSetAsCourseImage(event.target.checked)} />
          Use an uploaded image as the course cover
        </label>
        <label className="flex items-start gap-2 text-xs">
          <input type="checkbox" checked={disableVideoDownload} onChange={(event) => setDisableVideoDownload(event.target.checked)} className="mt-0.5" />
          <span>
            Disable video download controls for this upload
            <span className="mt-1 block text-[#748190]">This hides download controls and links in the course player; it cannot prevent someone from capturing a video delivered to their browser.</span>
          </span>
        </label>
        <button type="button" disabled={uploadingMedia || !canManageMedia} onClick={() => chooseFile({
          itemId: uploadLessonId,
          setCourseImage: setAsCourseImage,
          disableDownload: disableVideoDownload,
        })} className={button}>
          {uploadingMedia ? "Uploading…" : "Choose video or file"}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,application/pdf,application/zip,.jpg,.jpeg,.png,.webp,.mp4,.webm,.pdf,.zip,.docx,.xlsx,.pptx,.txt"
          className="hidden"
          onChange={handleFileChange}
        />
        {!canManageMedia ? <p className="text-xs text-[#748190]">Save your course changes before uploading or removing files.</p> : null}
        {mediaItems.length ? (
          <ul className="divide-y divide-[#EEF0F3]">
            {mediaItems.map((asset) => (
              <li key={asset.id || asset.url} className="flex flex-wrap items-center gap-2 py-2 text-xs">
                <a href={asset.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-medium text-[#2563EB]">{asset.fileName || "Course file"}</a>
                {asset.itemId ? <span className="text-[#748190]">Lesson resource</span> : null}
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

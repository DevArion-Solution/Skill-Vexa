"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FiCheck,
  FiChevronDown,
  FiChevronLeft,
  FiChevronRight,
  FiDownload,
  FiEdit3,
  FiFileText,
  FiFolder,
  FiLock,
  FiPlayCircle,
} from "react-icons/fi";
import { TbPin } from "react-icons/tb";
import CourseVideoPlayer from "@/components/CourseVideoPlayer";
import { FocusTopBar } from "@/components/dashboard/DashboardShell";
import { useStoredValue } from "@/lib/useStoredValue";
import { useApiContent } from "@/lib/useApiContent";
import { apiRequest } from "@/lib/api";

function itemIcon(item) {
  if (item.type === "lesson") return <FiPlayCircle className="h-4 w-4" />;
  if (item.type === "exercise") return <TbPin className="h-4 w-4" />;
  return <FiFileText className="h-4 w-4" />;
}

function VideoStage({ course, item, onComplete }) {
  const videos = (course.materials || []).filter((material) =>
    material.mimeType?.startsWith("video/") || material.resourceType === "video",
  );
  const video = videos.find((material) => material.itemId === item.id) ||
    videos.find((material) => !material.itemId && material.sectionId === item.sectionId) ||
    videos.find((material) => !material.itemId && !material.sectionId);
  const src = video?.url || item.videoUrl;
  return (
    <>
      <div className="aspect-video w-full overflow-hidden bg-[#0B1220]">
        {src ? (
          <CourseVideoPlayer
            key={src}
            src={src}
            poster={course.image || course.heroImage || undefined}
            disableDownload={video?.downloadDisabled === true}
            onEnded={onComplete}
            className="h-full w-full"
          />
        ) : (
          <div className="px-6 text-center text-white">
            <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-white/60">{course.title}</p>
            <p className="mt-3 text-[22px] font-semibold">{item.title}</p>
            <p className="mt-2 text-[14px] text-white/70">A video lesson has not been uploaded for this lesson yet.</p>
          </div>
        )}
      </div>
      {item.description ? <p className="whitespace-pre-wrap bg-white px-6 py-5 text-sm leading-6 text-[#3D4653]">{item.description}</p> : null}
    </>
  );
}

function ReadingStage({ item, onComplete, completed }) {
  return (
    <article className="min-h-[360px] bg-white p-6 sm:p-10">
      <h2 className="text-xl font-semibold text-[#0F172A]">{item.title}</h2>
      {item.description ? <p className="mt-2 text-sm leading-6 text-[#545C69]">{item.description}</p> : null}
      <div className="mt-6 whitespace-pre-wrap text-[15px] leading-7 text-[#3D4653]">
        {item.content || <span className="text-[#748190]">Reading notes have not been added yet.</span>}
      </div>
      <button type="button" disabled={completed} onClick={onComplete} className="mt-6 h-10 rounded-[5px] bg-[#2563EB] px-5 text-sm font-semibold text-white disabled:opacity-50">
        {completed ? "Completed" : "Mark reading complete"}
      </button>
    </article>
  );
}

function QuizStage({ courseId, item, onComplete }) {
  const [pickedAnswers, setPickedAnswers] = useState({});
  const [feedback, setFeedback] = useState({});
  const [checking, setChecking] = useState({});
  const [submitted, setSubmitted] = useState(null);
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const questions = Array.isArray(item.questions) ? item.questions : [];
  useEffect(() => {
    let active = true;
    apiRequest(`/api/content/course/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(item.id)}/attempts`)
      .then(({ items: attempts }) => { if (active && attempts[0]) setSubmitted(attempts[0]); })
      .catch((error) => { if (active) setSubmitError(error.message); });
    return () => { active = false; };
  }, [courseId, item.id]);
  async function checkAnswer(questionIndex) {
    const answerIndex = pickedAnswers[questionIndex];
    if (!Number.isInteger(answerIndex)) return;
    setChecking((state) => ({ ...state, [questionIndex]: true }));
    setFeedback((state) => ({ ...state, [questionIndex]: { error: "" } }));
    try {
      const result = await apiRequest(`/api/content/course/${encodeURIComponent(courseId)}/quiz/answer`, {
        method: "POST",
        body: JSON.stringify({ itemId: item.id, questionIndex, answerIndex }),
      });
      setFeedback((state) => ({ ...state, [questionIndex]: result }));
    } catch (error) {
      setFeedback((state) => ({ ...state, [questionIndex]: { error: error.message } }));
    } finally {
      setChecking((state) => ({ ...state, [questionIndex]: false }));
    }
  }
  async function submitQuiz() {
    setSubmitting(true);
    setSubmitError("");
    try {
      const { attempt } = await apiRequest(`/api/content/course/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(item.id)}/submit`, {
        method: "POST",
        body: JSON.stringify({ answers: questions.map((_, index) => pickedAnswers[index]) }),
      });
      setSubmitted(attempt);
      onComplete(item.id);
    } catch (error) {
      setSubmitError(error.message);
    } finally {
      setSubmitting(false);
    }
  }
  return (
    <div className="min-h-[360px] space-y-6 bg-white p-6 sm:p-10">
      <div>
        <h2 className="text-xl font-semibold text-[#0F172A]">{item.title}</h2>
        {item.description ? <p className="mt-2 text-sm text-[#545C69]">{item.description}</p> : null}
      </div>
      {questions.length ? questions.map((question, questionIndex) => {
        const result = feedback[questionIndex];
        const picked = pickedAnswers[questionIndex];
        return (
          <section key={`${item.id}-question-${questionIndex}`} className="border-t border-[#E5E7EB] pt-5">
            <p className="font-semibold text-[#0F172A]">{questionIndex + 1}. {question.question}</p>
            <ul className="mt-4 space-y-2">
              {(question.options || []).map((option, answerIndex) => (
                <li key={`${questionIndex}-${answerIndex}`}>
                  <label className={`flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-sm ${
                    result?.correctIndex === answerIndex
                      ? "border-[#16A34A] bg-[#F0FDF4]"
                      : result && picked === answerIndex && !result.correct
                        ? "border-[#DC2626] bg-[#FEF2F2]"
                        : picked === answerIndex ? "border-[#2563EB] bg-[#EFF4FF]" : "border-[#E5E7EB]"
                  }`}>
                    <input type="radio" name={`${item.id}-${questionIndex}`} checked={picked === answerIndex} onChange={() => {
                      setPickedAnswers((state) => ({ ...state, [questionIndex]: answerIndex }));
                      setFeedback((state) => ({ ...state, [questionIndex]: undefined }));
                    }} />
                    {option}
                  </label>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button type="button" disabled={!Number.isInteger(picked) || checking[questionIndex]} onClick={() => checkAnswer(questionIndex)} className="h-10 rounded-[5px] bg-[#2563EB] px-5 text-sm font-semibold text-white disabled:opacity-50">
                {checking[questionIndex] ? "Checking…" : "Check Answer"}
              </button>
              {result ? (
                result.error
                  ? <p role="alert" className="text-sm text-red-700">{result.error}</p>
                  : <p className={`text-sm font-semibold ${result.correct ? "text-[#15803D]" : "text-[#B91C1C]"}`}>
                    {result.correct ? "Correct!" : `Not quite. Correct answer: ${result.correctAnswer}`}
                    {result.explanation ? ` ${result.explanation}` : ""}
                  </p>
              ) : null}
            </div>
          </section>
        );
      }) : <p className="text-sm text-[#748190]">No quiz questions have been added yet.</p>}
      {questions.length ? (
        <div className="border-t border-[#E5E7EB] pt-5">
          {submitted ? <p className={`mb-3 text-sm font-semibold ${submitted.passed ? "text-green-700" : "text-red-700"}`}>Score: {submitted.score}/{submitted.totalQuestions} · {submitted.passed ? "Passed" : "Not passed"}</p> : null}
          {submitError ? <p role="alert" className="mb-3 text-sm text-red-700">{submitError}</p> : null}
          <button type="button" disabled={submitting || Object.keys(pickedAnswers).length !== questions.length} onClick={submitQuiz} className="h-10 rounded-[5px] bg-[#2563EB] px-5 text-sm font-semibold text-white disabled:opacity-50">
            {submitting ? "Submitting…" : submitted ? "Submit another attempt" : "Submit quiz"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function ExerciseStage({ courseId, course, item, onProgressRefresh }) {
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [submission, setSubmission] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deadlinePassed, setDeadlinePassed] = useState(false);
  const submissionType = item.submissionType || "text";
  const resources = [
    ...(Array.isArray(item.resources) ? item.resources : []),
    ...(Array.isArray(course.materials) ? course.materials.filter((material) => material.itemId === item.id).map((material) => material.url) : []),
  ];
  useEffect(() => {
    if (!item.deadline) return undefined;
    const timer = window.setTimeout(
      () => setDeadlinePassed(true),
      Math.max(0, Date.parse(item.deadline) - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [item.deadline]);

  useEffect(() => {
    let active = true;
    apiRequest(`/api/content/course/${encodeURIComponent(courseId)}/exercises/${encodeURIComponent(item.id)}/submissions`)
      .then(({ items }) => { if (active) setSubmission(items[0] || null); })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [courseId, item.id]);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      let attachmentId;
      if (file) {
        const { attachment } = await apiRequest(`/api/content/course/${encodeURIComponent(courseId)}/exercises/${encodeURIComponent(item.id)}/submission-file`, {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
            "X-File-Name": encodeURIComponent(file.name),
            "X-File-Type": file.type,
          },
          body: file,
        });
        attachmentId = attachment.id;
      }
      const { submission: created } = await apiRequest(`/api/content/course/${encodeURIComponent(courseId)}/exercises/${encodeURIComponent(item.id)}/submissions`, {
        method: "POST",
        body: JSON.stringify({ text, attachmentId }),
      });
      setSubmission({ ...created, attachment: attachmentId ? { url: `/api/media/${attachmentId}`, fileName: file.name } : null });
      setText("");
      setFile(null);
      await onProgressRefresh();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="min-h-[360px] bg-white p-6 sm:p-10">
      <h2 className="text-xl font-semibold text-[#0F172A]">{item.title}</h2>
      {item.description ? <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#545C69]">{item.description}</p> : null}
      <div className="mt-4 rounded-lg bg-[#F8FAFC] p-4">
        <p className="whitespace-pre-wrap text-sm leading-6 text-[#0F172A]">{item.instructions || "Exercise instructions are not available."}</p>
        <p className="mt-3 text-xs text-[#748190]">
          Maximum marks: {item.maximumMarks ?? "—"} · Passing marks: {item.passingMarks ?? "—"}
          {item.deadline ? ` · Deadline: ${new Date(item.deadline).toLocaleString()}` : ""}
        </p>
      </div>
      {Array.isArray(item.evaluationCriteria) && item.evaluationCriteria.length ? (
        <div className="mt-4"><p className="text-sm font-semibold">Evaluation criteria</p><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#545C69]">{item.evaluationCriteria.map((criterion, index) => <li key={`${criterion}-${index}`}>{criterion}</li>)}</ul></div>
      ) : null}
      {resources.length ? <ul className="mt-4 space-y-2 text-sm">{resources.map((url, index) => <li key={`${url}-${index}`}><a href={url} target="_blank" rel="noreferrer" className="text-[#2563EB] underline">Resource {index + 1}</a></li>)}</ul> : null}
      {submission ? (
        <div className="mt-5 rounded-lg border border-[#D5D9DF] p-4">
          <p className="font-semibold">Latest submission · {submission.status}</p>
          {submission.text ? <p className="mt-2 whitespace-pre-wrap text-sm">{submission.text}</p> : null}
          {submission.attachment ? <a href={submission.attachment.url} className="mt-2 inline-block text-sm text-[#2563EB] underline">{submission.attachment.fileName}</a> : null}
          {submission.status === "graded" ? <p className="mt-2 text-sm">Grade: {submission.marksAwarded}/{item.maximumMarks} · {Number(submission.marksAwarded) >= Number(item.passingMarks ?? 0) ? "Passed" : "Not passed"}{submission.feedback ? ` · ${submission.feedback}` : ""}</p> : <p className="mt-2 text-sm text-[#748190]">Your work is waiting for instructor review.</p>}
        </div>
      ) : null}
      {deadlinePassed ? <p className="mt-4 text-sm font-semibold text-red-700">The deadline has passed; new submissions are closed.</p> : (
        <form onSubmit={submit} className="mt-5 space-y-3">
          {submissionType !== "file" ? <label className="block text-sm font-medium">Your response<textarea value={text} onChange={(event) => setText(event.target.value)} rows={6} maxLength={20_000} required={submissionType === "text"} className="mt-2 w-full rounded-md border border-[#D5D9DF] p-3 text-sm outline-none focus:border-[#2563EB]" placeholder="Write your exercise response." /></label> : null}
          {submissionType !== "text" ? <label className="block text-sm font-medium">Attach your file<input type="file" required={submissionType === "file"} onChange={(event) => setFile(event.target.files?.[0] || null)} className="mt-2 block w-full rounded-md border border-[#D5D9DF] p-2 text-sm" /></label> : null}
          {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
          <button type="submit" disabled={saving || (submissionType === "text_file" && !text.trim() && !file)} className="h-10 rounded-[5px] bg-[#2563EB] px-5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Submitting…" : submission ? "Submit another attempt" : "Submit exercise"}</button>
        </form>
      )}
    </article>
  );
}

function ExamStage({ courseId, item, onComplete }) {
  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [result, setResult] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saveInFlight = useRef(Promise.resolve());
  const questions = attempt?.questions || [];

  useEffect(() => {
    let active = true;
    apiRequest(`/api/content/course/${encodeURIComponent(courseId)}/exams/${encodeURIComponent(item.id)}/attempts`)
      .then(({ items: attempts }) => {
        if (active && attempts[0] && attempts[0].status !== "in_progress") setResult(attempts[0]);
      })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [courseId, item.id]);

  useEffect(() => {
    if (!attempt) return undefined;
    const durationExpiry = new Date(attempt.startedAt).getTime() + attempt.durationMinutes * 60_000;
    const expiresAt = attempt.endAt ? Math.min(durationExpiry, Date.parse(attempt.endAt)) : durationExpiry;
    const updateTime = () => setSecondsLeft(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
    updateTime();
    const timer = window.setInterval(updateTime, 1000);
    return () => window.clearInterval(timer);
  }, [attempt]);

  useEffect(() => {
    if (!attempt || busy) return undefined;
    const timer = window.setTimeout(() => {
      saveInFlight.current = apiRequest(`/api/content/course/${encodeURIComponent(courseId)}/exams/${encodeURIComponent(item.id)}/attempts/${encodeURIComponent(attempt.attemptId)}`, {
        method: "PATCH",
        body: JSON.stringify({ answers }),
      }).catch((requestError) => {
        setError(requestError.message);
        throw requestError;
      });
      saveInFlight.current.catch(() => {});
    }, 400);
    return () => window.clearTimeout(timer);
  }, [answers, attempt, busy, courseId, item.id]);

  async function startExam() {
    setBusy(true);
    setError("");
    try {
      const opened = await apiRequest(`/api/content/course/${encodeURIComponent(courseId)}/exams/${encodeURIComponent(item.id)}/attempts`, { method: "POST", body: JSON.stringify({}) });
      setAttempt(opened);
      setAnswers(opened.questions.map((_, index) => opened.answers?.[index] ?? null));
      setResult(null);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  const submitExam = useCallback(async () => {
    if (!attempt || busy) return;
    setBusy(true);
    setError("");
    try {
      const durationExpiry = new Date(attempt.startedAt).getTime() + attempt.durationMinutes * 60_000;
      const expiresAt = attempt.endAt ? Math.min(durationExpiry, Date.parse(attempt.endAt)) : durationExpiry;
      if (Date.now() <= expiresAt) {
        await saveInFlight.current.catch(() => {});
        await apiRequest(`/api/content/course/${encodeURIComponent(courseId)}/exams/${encodeURIComponent(item.id)}/attempts/${encodeURIComponent(attempt.attemptId)}`, {
          method: "PATCH",
          body: JSON.stringify({ answers }),
        });
      }
      const { attempt: submitted } = await apiRequest(`/api/content/course/${encodeURIComponent(courseId)}/exams/${encodeURIComponent(item.id)}/submit`, {
        method: "POST",
        body: JSON.stringify({ attemptId: attempt.attemptId, answers }),
      });
      setResult(submitted);
      onComplete(item.id);
      setAttempt(null);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }, [answers, attempt, busy, courseId, item.id, onComplete]);

  useEffect(() => {
    if (!attempt || busy || secondsLeft > 0) return undefined;
    const durationExpiry = new Date(attempt.startedAt).getTime() + attempt.durationMinutes * 60_000;
    const expiresAt = attempt.endAt ? Math.min(durationExpiry, Date.parse(attempt.endAt)) : durationExpiry;
    if (Date.now() < expiresAt) return undefined;
    const timer = window.setTimeout(() => { void submitExam(); }, 0);
    return () => window.clearTimeout(timer);
  }, [attempt, busy, secondsLeft, submitExam]);

  if (result) {
    return (
      <article className="min-h-[360px] space-y-5 bg-white p-6 sm:p-10">
        <h2 className="text-xl font-semibold">{item.title} · Results</h2>
        <p className="text-lg font-semibold">Score: {result.score}/{result.totalMarks}{result.passed === null ? " · Awaiting manual grading" : result.passed ? " · Passed" : " · Not passed"}</p>
        {result.feedback ? <p className="text-sm text-[#545C69]">{result.feedback}</p> : null}
        <ol className="space-y-4">
          {(result.questions || []).map((question, index) => (
            <li key={`${item.id}-result-${index}`} className="rounded-lg border border-[#E5E7EB] p-4">
              <p className="font-semibold">{index + 1}. {question.question}</p>
              <p className="mt-2 text-sm">Your answer: {String(result.answers?.[index] ?? "Not answered")}</p>
              <p className="mt-1 text-sm text-[#15803D]">Correct answer: {question.type === "mcq" ? question.options?.[question.answer] : String(question.answer)}</p>
            </li>
          ))}
        </ol>
        <button type="button" disabled={busy} onClick={startExam} className="h-10 rounded-[5px] border border-[#2563EB] px-5 text-sm font-semibold text-[#2563EB] disabled:opacity-50">Retake exam</button>
      </article>
    );
  }

  if (!attempt) {
    const totalMarks = (item.questions || []).reduce((total, question) => total + (Number(question.marks) || 0), 0);
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center bg-white p-8 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-[#EFF4FF] text-[#2563EB]"><FiLock className="h-6 w-6" /></span>
        <h2 className="mt-4 text-[22px] font-semibold text-[#0F172A]">{item.title}</h2>
        <p className="mt-2 max-w-xl whitespace-pre-wrap text-sm leading-6 text-[#545C69]">{item.instructions || item.description}</p>
        <p className="mt-3 text-sm text-[#748190]">{item.durationMinutes} minutes · {item.questions?.length || 0} questions · {totalMarks} marks · Pass: {item.passingMarks}</p>
        {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
        <button type="button" disabled={busy} onClick={startExam} className="mt-6 h-11 rounded-[5px] bg-[#2563EB] px-7 text-[15px] font-semibold text-white disabled:opacity-50">{busy ? "Starting…" : "Start exam"}</button>
      </div>
    );
  }

  return (
    <article className="min-h-[360px] bg-white p-6 sm:p-10">
      <div className="flex items-center justify-between gap-3">
        <div><h2 className="text-xl font-semibold">{item.title}</h2><p className="mt-1 text-sm text-[#748190]">Time remaining: {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}</p></div>
        <button type="button" disabled={busy} onClick={submitExam} className="h-10 rounded-[5px] bg-[#2563EB] px-5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Submitting…" : "Submit exam"}</button>
      </div>
      {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
      <ol className="mt-6 space-y-6">
        {questions.map((question, index) => (
          <li key={`${item.id}-question-${index}`} className="border-t border-[#E5E7EB] pt-5">
            <p className="font-semibold">{index + 1}. {question.question} <span className="text-xs font-normal text-[#748190]">({question.marks} marks)</span></p>
            {question.type === "mcq" ? (
              <div className="mt-3 space-y-2">{question.options.map((option, optionIndex) => <label key={`${index}-${optionIndex}`} className="flex items-center gap-3 rounded-md border border-[#E5E7EB] p-3 text-sm"><input type="radio" name={`exam-${index}`} checked={answers[index] === optionIndex} onChange={() => setAnswers((values) => values.map((value, position) => position === index ? optionIndex : value))} />{option}</label>)}</div>
            ) : question.type === "true_false" ? (
              <div className="mt-3 flex gap-4">{[true, false].map((answer) => <label key={String(answer)} className="flex items-center gap-2 text-sm"><input type="radio" name={`exam-${index}`} checked={answers[index] === answer} onChange={() => setAnswers((values) => values.map((value, position) => position === index ? answer : value))} />{answer ? "True" : "False"}</label>)}</div>
            ) : <textarea value={answers[index] || ""} onChange={(event) => setAnswers((values) => values.map((value, position) => position === index ? event.target.value : value))} rows={3} maxLength={5000} className="mt-3 w-full rounded-md border border-[#D5D9DF] p-3 text-sm" placeholder="Type your short answer." />}
          </li>
        ))}
      </ol>
    </article>
  );
}

function PracticeStage({ courseId, number, item }) {
  return (
    <div className="flex min-h-[360px] flex-col items-center justify-center bg-white p-8 text-center">
      <FiFileText className="h-10 w-10 text-[#2563EB]" />
      <p className="mt-4 text-[22px] font-semibold">{item.title}</p>
      <p className="mt-2 text-sm text-[#748190]">{item.meta}</p>
      <Link href={`/admin/exams/${courseId}--${number}`} className="mt-6 inline-flex h-11 items-center rounded-[5px] bg-[#2563EB] px-7 text-[15px] font-semibold text-white">Start practice exam</Link>
    </div>
  );
}

function CurriculumPanel({ sections, currentId, completed, onSelect }) {
  const currentSection = sections.find((section) => section.items.some((item) => item.id === currentId))?.number;
  const [openSections, setOpenSections] = useState(() => [currentSection || 1]);
  const toggle = (number) => setOpenSections((list) => (list.includes(number) ? list.filter((value) => value !== number) : [...list, number]));
  return (
    <div className="divide-y divide-[#E5E7EB]">
      {sections.map((section) => {
        const open = openSections.includes(section.number);
        const done = section.items.every((item) => completed.includes(item.id));
        return (
          <div key={section.number}>
            <button type="button" onClick={() => toggle(section.number)} aria-expanded={open} className="flex w-full items-start gap-3 px-5 py-4 text-left">
              <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${done ? "border-[#2563EB] bg-[#2563EB] text-white" : "border-[#545C69]"}`}>{done ? <FiCheck className="h-3 w-3" /> : null}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-semibold text-[#0F172A]">{section.number}. {section.title}</span>
                <span className="text-[13px] text-[#748190]">{section.duration}</span>
              </span>
              <FiChevronDown className={`mt-1 h-4 w-4 shrink-0 text-[#748190] transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
            {open ? (
              <ul className="pb-2">
                {section.items.map((item) => {
                  const active = item.id === currentId;
                  const isDone = completed.includes(item.id);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => onSelect(item.id)}
                        className={`flex w-full items-start gap-3 px-5 py-3 pl-9 text-left transition-colors ${active ? "bg-[#E8EEFB]" : "hover:bg-[#F5F7FA]"}`}
                      >
                        <span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border-[1.5px] ${isDone ? "border-[#2563EB] bg-[#2563EB] text-white" : "border-[#545C69]"}`}>{isDone ? <FiCheck className="h-2.5 w-2.5" /> : null}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14px] text-[#0F172A]">{item.title}</span>
                          <span className="mt-1 inline-flex items-center gap-1.5 text-[12px] text-[#545C69]">{itemIcon(item)} {item.meta}</span>
                        </span>
                        {item.resources ? (
                          <span className="mt-1 inline-flex shrink-0 items-center gap-1 rounded-[5px] border border-[#545C69] px-2 py-1 text-[11px] text-[#0F172A]">
                            <FiFolder className="h-3 w-3" /> Resources
                          </span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export default function CoursePlayer({ courseId }) {
  const { items: apiCourses, loading: catalogLoading, error: catalogError } = useApiContent("course");
  const foundCourse = useMemo(
    () => apiCourses.find((item) => item.id === courseId),
    [apiCourses, courseId],
  );
  const course = useMemo(
    () => foundCourse || { id: courseId, title: "", duration: "0 hours", materials: [] },
    [courseId, foundCourse],
  );
  const sections = useMemo(() => foundCourse?.curriculum || [], [foundCourse]);
  const items = useMemo(() => sections.flatMap((section, sectionIndex) =>
    (section.items || []).map((item) => ({
      ...item,
      sectionId: section.id || `section-${sectionIndex + 1}`,
    })),
  ), [sections]);
  const lessons = items.filter((item) => ["lesson", "reading", "quiz"].includes(item.type));
  const [currentId, setCurrentId] = useState(null);
  const activeId = items.some((item) => item.id === currentId) ? currentId : items[0]?.id || null;
  const [localProgress, setLocalProgress] = useStoredValue(`skillvexa-admin-course-${courseId}`, { notes: [] });
  const [completed, setCompleted] = useState([]);
  const [certificate, setCertificate] = useState(null);
  const [progressError, setProgressError] = useState("");
  const notes = localProgress.notes || [];
  const [panelOpen, setPanelOpen] = useState(true);
  const [panelTab, setPanelTab] = useState("Curriculum");
  const [bottomTab, setBottomTab] = useState("Resources");
  const [noteDraft, setNoteDraft] = useState(null);
  const currentIndex = items.findIndex((item) => item.id === activeId);
  const current = items[currentIndex];
  const currentSectionIndex = sections.findIndex((section) =>
    Array.isArray(section.items) && section.items.some((item) => item.id === current?.id),
  );
  const currentSection = sections[currentSectionIndex];
  const currentSectionId = currentSection
    ? currentSection.id || `section-${currentSectionIndex + 1}`
    : "";
  const practiceNumber = items.filter((item, index) => item.type === "practice" && index <= currentIndex).length;
  const lessonsDone = lessons.filter((item) => completed.includes(item.id)).length;
  const materials = Array.isArray(course.materials) ? course.materials : [];
  const sectionIds = new Set(sections.map((section, index) => section.id || `section-${index + 1}`));
  const currentMaterials = materials.filter((material) =>
    (material.itemId && material.itemId === current?.id) ||
    (!material.itemId && material.sectionId === currentSectionId) ||
    (!material.itemId && material.sectionId && !sectionIds.has(material.sectionId)) ||
    (!material.itemId && !material.sectionId),
  );
  const [relatedQuestions, setRelatedQuestions] = useState([]);
  const [relatedQuestionError, setRelatedQuestionError] = useState("");
  const refreshProgress = useCallback(async () => {
    try {
      const result = await apiRequest(`/api/content/course/${encodeURIComponent(courseId)}/progress`);
      setCompleted(result.completedItems);
      setCertificate(result.certificate);
      setProgressError("");
    } catch (error) {
      setProgressError(error.message);
    }
  }, [courseId, setCompleted, setCertificate, setProgressError]);

  useEffect(() => {
    let active = true;
    apiRequest(`/api/content/course/${encodeURIComponent(courseId)}/progress`)
      .then((result) => {
        if (active) {
          setCompleted(result.completedItems);
          setCertificate(result.certificate);
          setProgressError("");
        }
      })
      .catch((error) => { if (active) setProgressError(error.message); });
    return () => { active = false; };
  }, [courseId, setCompleted, setCertificate, setProgressError]);

  const markCompleted = useCallback(async (itemId, resourceId) => {
    try {
      const result = await apiRequest(`/api/content/course/${encodeURIComponent(courseId)}/progress`, {
        method: "POST",
        body: JSON.stringify(resourceId ? { resourceId } : { itemId }),
      });
      setCompleted((current) => [...new Set([...current, resourceId ? `resource:${resourceId}` : itemId])]);
      setCertificate(result.certificate || null);
      setProgressError("");
    } catch (error) {
      setProgressError(error.message);
    }
  }, [courseId, setCompleted, setCertificate, setProgressError]);
  useEffect(() => {
    let active = true;
    if (!courseId) return;
    apiRequest("/api/community/posts?kind=question")
      .then(({ items: questions }) => {
        if (active) {
          setRelatedQuestions(questions.filter((question) => question.courseSlug === courseId));
          setRelatedQuestionError("");
        }
      })
      .catch((error) => { if (active) setRelatedQuestionError(error.message); });
    return () => { active = false; };
  }, [courseId]);

  if (!foundCourse && catalogLoading) {
    return <div role="status" className="grid min-h-screen place-items-center px-6 text-center text-sm text-[#748190]">Loading course...</div>;
  }
  if (!foundCourse) {
    return <div className="grid min-h-screen place-items-center px-6 text-center text-sm text-red-700">{catalogError || "This course is no longer available."}</div>;
  }
  if (!items.length) {
    return <div className="grid min-h-screen place-items-center px-6 text-center text-sm text-[#748190]">This course does not have any learning content yet.</div>;
  }
  if (!current) {
    return <div role="status" className="grid min-h-screen place-items-center px-6 text-center text-sm text-[#748190]">Loading course content...</div>;
  }

  const goNext = () => { if (currentIndex < items.length - 1) setCurrentId(items[currentIndex + 1].id); };

  return (
    <div className="min-h-screen bg-[#FAFAFB] pt-16">
      <FocusTopBar backHref="/admin/courses" title={course.title} progress={<><b className="text-white">{lessonsDone}</b>/{lessons.length} <span className="text-[#60A5FA]">lectures</span></>} />
      {progressError ? <p role="alert" className="border-b border-red-200 bg-red-50 px-5 py-2 text-sm text-red-700">{progressError}</p> : null}
      {certificate ? <p className="border-b border-green-200 bg-green-50 px-5 py-2 text-sm font-semibold text-green-800">Course completed. Your certificate is available in your profile.</p> : null}
      <div className="flex flex-col lg:flex-row">
        <main className="min-w-0 flex-1">
          {current.type === "lesson" ? (
            <VideoStage key={current.id} course={course} item={current} onComplete={() => markCompleted(current.id)} />
          ) : current.type === "reading" ? (
            <ReadingStage key={current.id} item={current} completed={completed.includes(current.id)} onComplete={() => markCompleted(current.id)} />
          ) : current.type === "quiz" ? (
            <QuizStage key={current.id} courseId={courseId} item={current} onComplete={refreshProgress} />
          ) : current.type === "exercise" ? (
              <ExerciseStage key={current.id} courseId={courseId} course={course} item={current} onProgressRefresh={refreshProgress} />
          ) : current.type === "exam" ? (
              <ExamStage key={current.id} courseId={courseId} item={current} onComplete={refreshProgress} />
          ) : current.type === "practice" ? (
            <PracticeStage item={current} courseId={courseId} number={practiceNumber} />
          ) : (
            <ExamStage key={current.id} courseId={courseId} item={current} onComplete={refreshProgress} />
          )}

          <div className="px-4 py-5 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex border-b-2 border-[#D5D9DF]">
                {["Resources", "My notes"].map((tab) => (
                  <button key={tab} type="button" onClick={() => setBottomTab(tab)} className={`-mb-[2px] min-w-[140px] border-b-2 px-6 pb-2.5 text-[14px] font-semibold ${bottomTab === tab ? "border-[#2563EB] text-[#2563EB]" : "border-transparent text-[#748190] hover:text-[#0F172A]"}`}>
                    {tab}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => { setBottomTab("My notes"); setNoteDraft(""); }} className="inline-flex h-10 items-center gap-2 rounded-[5px] border border-[#545C69] px-4 text-[14px] font-semibold text-[#0F172A] hover:bg-white">
                <FiEdit3 className="h-4 w-4" /> Add note
              </button>
            </div>

            <div className="min-h-[120px] py-5">
              {bottomTab === "Resources" ? (
                currentMaterials.length ? (
                  <ul className="space-y-3">
                    {currentMaterials.map((material) => (
                      <li key={material.id || material.url}>
                        {material.resourceType === "video" && material.downloadDisabled ? (
                          <span className="inline-flex items-center gap-2.5 text-[15px] text-[#0F172A]">
                            <FiFileText className="h-5 w-5 text-[#DC2626]" /> {material.fileName}
                            <span className="text-xs text-[#748190]">Download disabled</span>
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-3">
                            <a href={material.url} download={material.fileName} className="inline-flex items-center gap-2.5 text-[15px] text-[#0F172A] hover:text-[#2563EB]">
                              <FiFileText className="h-5 w-5 text-[#DC2626]" /> {material.fileName}
                              <FiDownload className="h-4 w-4" />
                            </a>
                            {material.id ? <button type="button" disabled={completed.includes(`resource:${material.id}`)} onClick={() => markCompleted("", material.id)} className="text-xs font-semibold text-[#2563EB] disabled:text-green-700">{completed.includes(`resource:${material.id}`) ? "Reviewed" : "Mark reviewed"}</button> : null}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : current.resources ? (
                  <p className="text-[14px] text-[#748190]">No course resources have been uploaded for this lesson yet.</p>
                ) : (
                  <p className="text-[14px] text-[#748190]">There are no resources for this item.</p>
                )
              ) : (
                <div className="space-y-3">
                  {noteDraft !== null ? (
                    <div className="rounded-[10px] border border-[#D5D9DF] bg-white p-3">
                      <textarea autoFocus value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} rows={3} placeholder={`Note for "${current.title}"`} className="w-full resize-none text-[14px] outline-none" />
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setNoteDraft(null)} className="h-9 px-4 text-[13px] font-semibold text-[#545C69]">Cancel</button>
                        <button
                          type="button"
                          disabled={!noteDraft.trim()}
                          onClick={() => {
                            setLocalProgress({ ...localProgress, notes: [{ id: Date.now(), itemTitle: current.title, text: noteDraft.trim() }, ...notes] });
                            setNoteDraft(null);
                          }}
                          className="h-9 rounded-[5px] bg-[#2563EB] px-4 text-[13px] font-semibold text-white disabled:opacity-50"
                        >
                          Save note
                        </button>
                      </div>
                    </div>
                  ) : null}
                  {notes.length ? (
                    notes.map((note) => (
                      <div key={note.id} className="rounded-[10px] bg-white p-4 shadow-[0_2px_8px_rgba(15,23,42,0.06)]">
                        <p className="text-[12px] font-semibold text-[#748190]">{note.itemTitle}</p>
                        <p className="mt-1 whitespace-pre-wrap text-[14px] text-[#0F172A]">{note.text}</p>
                        <button type="button" onClick={() => setLocalProgress({ ...localProgress, notes: notes.filter((item) => item.id !== note.id) })} className="mt-2 text-[12px] font-semibold text-[#B91C1C]">Delete</button>
                      </div>
                    ))
                  ) : noteDraft === null ? (
                    <p className="text-[14px] text-[#748190]">You haven&apos;t taken any notes yet. Click “Add note” to save your thoughts while learning.</p>
                  ) : null}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3">
              {currentIndex > 0 ? (
                <button type="button" onClick={() => setCurrentId(items[currentIndex - 1].id)} className="inline-flex h-10 items-center gap-1.5 rounded-[5px] border border-[#D5D9DF] px-4 text-[14px] font-semibold text-[#545C69]">
                  <FiChevronLeft className="h-4 w-4" /> Previous
                </button>
              ) : null}
              <button type="button" onClick={goNext} disabled={currentIndex === items.length - 1} className="inline-flex h-10 items-center gap-1.5 rounded-[5px] bg-[#2563EB] px-5 text-[14px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50">
                Next <FiChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </main>

        <aside className={`relative border-l border-[#E5E7EB] bg-white transition-[width] lg:sticky lg:top-16 lg:h-[calc(100vh-64px)] ${panelOpen ? "lg:w-[440px]" : "lg:w-0"}`}>
          <button
            type="button"
            onClick={() => setPanelOpen((value) => !value)}
            aria-label={panelOpen ? "Hide course content" : "Show course content"}
            className="absolute -left-9 top-4 hidden h-12 w-9 place-items-center rounded-l-[8px] border border-r-0 border-[#E5E7EB] bg-white text-[#545C69] lg:grid"
          >
            {panelOpen ? <FiChevronRight className="h-4 w-4" /> : <FiChevronLeft className="h-4 w-4" />}
          </button>
          <div className={`flex h-full flex-col ${panelOpen ? "" : "lg:hidden"}`}>
            <div className="flex items-center gap-5 border-b border-[#E5E7EB] px-5 py-3">
              {["Curriculum", "Q&A", "Transcript"].map((tab) => (
                <button key={tab} type="button" onClick={() => setPanelTab(tab)} className={`text-[15px] font-semibold ${panelTab === tab ? "text-[#0F172A]" : "text-[#9BA3AE] hover:text-[#545C69]"}`}>
                  {tab}
                </button>
              ))}
              <span className="ml-auto inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[5px] border border-[#545C69] px-3 text-[12px] text-[#0F172A]">
                <FiDownload className="h-3.5 w-3.5" /> {materials.length} course resources
              </span>
            </div>
            <div className="flex-1 overflow-y-auto">
              {panelTab === "Curriculum" ? (
                <CurriculumPanel sections={sections} currentId={activeId} completed={completed} onSelect={setCurrentId} />
              ) : panelTab === "Q&A" ? (
                <div className="p-5">
                  <Link href={`/admin/qa-hub?course=${encodeURIComponent(courseId)}&section=${sections.findIndex((section) => section.items.some((item) => item.id === current.id)) + 1}&lesson=${encodeURIComponent(current.id)}`} className="inline-flex h-10 items-center rounded-[5px] bg-[#2563EB] px-5 text-[14px] font-semibold text-white">Ask a question</Link>
                  {relatedQuestionError ? <p role="alert" className="mt-4 text-sm text-red-700">{relatedQuestionError}</p> : null}
                  {relatedQuestions.length ? (
                    <ul className="mt-5 space-y-3">
                      {relatedQuestions.map((question) => (
                        <li key={question.id} className="rounded-[10px] border border-[#E5E7EB] p-4">
                          <p className="text-[14px] font-semibold text-[#0F172A]">{question.title}</p>
                          <p className="mt-1 text-[13px] text-[#545C69]">{question.body}</p>
                          {(question.comments || []).map((comment) => <p key={comment.id} className="mt-2 border-l-2 border-[#2563EB] pl-2 text-xs text-[#545C69]"><b>{comment.author}:</b> {comment.text}</p>)}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-5 text-[14px] text-[#748190]">No questions have been asked about this course yet. Be the first!</p>
                  )}
                </div>
              ) : (
                <div className="space-y-4 p-5 text-[14px] leading-7 text-[#3D4653]">
                  <p className="font-semibold text-[#0F172A]">{current.title}</p>
                  {current.type === "lesson" ? (
                    current.transcript
                      ? <p className="whitespace-pre-wrap">{current.transcript}</p>
                      : <p className="text-[#748190]">A transcript has not been added for this lesson yet.</p>
                  ) : (
                    <p className="text-[#748190]">Transcripts are available for video lessons only.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

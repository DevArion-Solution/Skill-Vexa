"use client";

import { useState } from "react";

const field = "w-full rounded-[6px] border border-[#D5D9DF] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#2563EB]";
const button = "rounded-[6px] border border-[#D5D9DF] px-4 py-2.5 text-sm font-semibold hover:bg-[#F8FAFC] disabled:opacity-50";

function defaultQuestion(type) {
  return type === "quiz"
    ? { question: "", options: ["", ""], answer: 0, explanation: "" }
    : { type: "mcq", question: "", options: ["", ""], answer: 0, marks: 1 };
}

export default function CourseAssessmentEditor({ item, sectionTitle, isNew, onBack, onSave, onDelete }) {
  const [draft, setDraft] = useState(item);
  const [validationError, setValidationError] = useState("");
  const isQuiz = draft.type === "quiz";
  const questions = Array.isArray(draft.questions) ? draft.questions : [];

  function updateQuestion(index, patch) {
    setDraft((current) => ({
      ...current,
      questions: current.questions.map((question, questionIndex) => questionIndex === index
        ? { ...question, ...patch }
        : question),
    }));
  }

  function removeQuestion(index) {
    setDraft((current) => ({ ...current, questions: current.questions.filter((_, questionIndex) => questionIndex !== index) }));
  }

  function addQuestion() {
    setDraft((current) => ({ ...current, questions: [...current.questions, defaultQuestion(current.type)] }));
  }

  function updateOption(questionIndex, optionIndex, text) {
    const question = questions[questionIndex];
    updateQuestion(questionIndex, {
      options: question.options.map((option, index) => index === optionIndex ? text : option),
    });
  }

  function removeOption(questionIndex, optionIndex) {
    const question = questions[questionIndex];
    if (question.options.length <= 2) return;
    const options = question.options.filter((_, index) => index !== optionIndex);
    const answer = question.answer === optionIndex ? 0 : question.answer > optionIndex ? question.answer - 1 : question.answer;
    updateQuestion(questionIndex, { options, answer });
  }

  function save() {
    const validQuestions = !isQuiz || (questions.length > 0 && questions.every((question) =>
      typeof question.question === "string" &&
      question.question.trim() &&
      Array.isArray(question.options) &&
      question.options.length >= 2 &&
      question.options.every((option) => typeof option === "string" && option.trim()) &&
      Number.isInteger(Number(question.answer)) &&
      Number(question.answer) >= 0 &&
      Number(question.answer) < question.options.length,
    ));
    if (!draft.title.trim() || !validQuestions) {
      setValidationError("Add a title and complete every quiz question with valid answer choices.");
      return;
    }
    if (!isQuiz && !(draft.instructions || "").trim()) {
      setValidationError("Add instructions for learners.");
      return;
    }
    if (!isQuiz && (!Number.isFinite(Number(draft.maximumMarks)) || Number(draft.maximumMarks) < 1 ||
      !Number.isFinite(Number(draft.passingMarks)) || Number(draft.passingMarks) < 0 ||
      Number(draft.passingMarks) > Number(draft.maximumMarks))) {
      setValidationError("Passing marks must be between zero and the maximum marks.");
      return;
    }
    if (isQuiz && (!Number.isFinite(Number(draft.passingPercent)) || Number(draft.passingPercent) < 0 || Number(draft.passingPercent) > 100)) {
      setValidationError("The quiz passing percentage must be between 0 and 100.");
      return;
    }
    setValidationError("");
    onSave({ ...draft, title: draft.title.trim() });
  }

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-[#F8FAFC]">
      <header className="sticky top-0 z-10 border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">{sectionTitle}</p>
            <h1 className="mt-1 text-xl font-semibold text-[#0F172A]">{isNew ? "Add" : "Edit"} {isQuiz ? "quiz" : "exercise"}</h1>
          </div>
          <button type="button" onClick={onBack} className={button}>Back to course</button>
        </div>
      </header>
      <div role="form" className="mx-auto max-w-5xl space-y-6 px-5 py-8">
        {validationError ? <p role="alert" className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">{validationError}</p> : null}
        <section className="space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-7">
          <h2 className="text-base font-semibold text-[#0F172A]">Assessment details</h2>
          <label className="block text-sm font-medium">Title
            <input required value={draft.title || ""} onChange={(event) => setDraft({ ...draft, title: event.target.value })} maxLength={180} className={`${field} mt-2`} />
          </label>
          <label className="block text-sm font-medium">Description (optional)
            <textarea value={draft.description || ""} onChange={(event) => setDraft({ ...draft, description: event.target.value })} rows={2} maxLength={2000} className={`${field} mt-2`} />
          </label>
          {isQuiz ? (
            <label className="block text-sm font-medium">Passing percentage
              <input type="number" min="0" max="100" step="1" value={draft.passingPercent ?? 60} onChange={(event) => setDraft({ ...draft, passingPercent: Number(event.target.value) })} className={`${field} mt-2 max-w-xs`} />
              <span className="mt-1 block text-xs text-[#748190]">Learners must correctly answer at least this percentage of questions.</span>
            </label>
          ) : (
            <>
              <label className="block text-sm font-medium">Instructions
                <textarea required value={draft.instructions || ""} onChange={(event) => setDraft({ ...draft, instructions: event.target.value })} rows={4} maxLength={10000} className={`${field} mt-2`} />
              </label>
              <label className="block text-sm font-medium">Submission type
                <select value={draft.submissionType || "text"} onChange={(event) => setDraft({ ...draft, submissionType: event.target.value })} className={`${field} mt-2`}>
                  <option value="text">Text response</option>
                  <option value="file">File upload</option>
                  <option value="text_file">Text and file upload</option>
                </select>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium">Maximum marks
                  <input required type="number" min="1" step="0.01" value={draft.maximumMarks ?? 100} onChange={(event) => setDraft({ ...draft, maximumMarks: Number(event.target.value) })} className={`${field} mt-2`} />
                </label>
                <label className="block text-sm font-medium">Passing marks
                  <input required type="number" min="0" step="0.01" value={draft.passingMarks ?? 60} onChange={(event) => setDraft({ ...draft, passingMarks: Number(event.target.value) })} className={`${field} mt-2`} />
                </label>
                <label className="block text-sm font-medium">Deadline (optional)
                  <input type="datetime-local" value={draft.deadline ? new Date(draft.deadline).toISOString().slice(0, 16) : ""} onChange={(event) => setDraft({ ...draft, deadline: event.target.value ? new Date(event.target.value).toISOString() : "" })} className={`${field} mt-2`} />
                </label>
              </div>
              <label className="block text-sm font-medium">Evaluation criteria
                <textarea value={(draft.evaluationCriteria || []).join("\n")} onChange={(event) => setDraft({ ...draft, evaluationCriteria: event.target.value.split("\n").map((line) => line.trim()).filter(Boolean) })} rows={3} className={`${field} mt-2`} placeholder="One criterion per line" />
              </label>
              <label className="block text-sm font-medium">Resource URLs
                <textarea value={(draft.resources || []).join("\n")} onChange={(event) => setDraft({ ...draft, resources: event.target.value.split("\n").map((line) => line.trim()).filter(Boolean) })} rows={3} className={`${field} mt-2`} placeholder="One supporting URL per line" />
              </label>
            </>
          )}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.requiredForCompletion !== false} onChange={(event) => setDraft({ ...draft, requiredForCompletion: event.target.checked })} className="accent-[#2563EB]" />Required for course completion</label>
        </section>
        {isQuiz ? <section className="space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-base font-semibold text-[#0F172A]">Questions</h2><p className="mt-1 text-sm text-[#748190]">Add each question, answer choices, and the correct answer.</p></div>
            <button type="button" onClick={addQuestion} className={button}>Add question</button>
          </div>
          {questions.map((question, questionIndex) => (
            <section key={`${draft.id}-question-${questionIndex}`} className="space-y-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Question {questionIndex + 1}</h3>
                <button type="button" disabled={questions.length <= 1} onClick={() => removeQuestion(questionIndex)} className="text-xs font-semibold text-red-700 disabled:opacity-50">Remove question</button>
              </div>
              <textarea required value={question.question || ""} onChange={(event) => updateQuestion(questionIndex, { question: event.target.value })} rows={2} maxLength={2000} className={field} placeholder="Enter the question" />
              {question.type === "mcq" || isQuiz ? (
                <>
                  {question.options.map((option, optionIndex) => (
                    <div key={`${questionIndex}-option-${optionIndex}`} className="flex items-center gap-2">
                      <input required value={option} onChange={(event) => updateOption(questionIndex, optionIndex, event.target.value)} maxLength={500} className={field} placeholder={`Choice ${optionIndex + 1}`} />
                      <button type="button" disabled={question.options.length <= 2} onClick={() => removeOption(questionIndex, optionIndex)} className="text-xs text-red-700 disabled:opacity-40">Remove</button>
                    </div>
                  ))}
                  <button type="button" disabled={question.options.length >= 8} onClick={() => updateQuestion(questionIndex, { options: [...question.options, ""] })} className="text-xs font-semibold text-[#2563EB] disabled:opacity-40">Add answer choice</button>
                  <label className="block text-sm font-medium">Correct answer
                    <select value={question.answer ?? 0} onChange={(event) => updateQuestion(questionIndex, { answer: Number(event.target.value) })} className={`${field} mt-2`}>
                      {question.options.map((option, optionIndex) => <option key={optionIndex} value={optionIndex}>{option || `Choice ${optionIndex + 1}`}</option>)}
                    </select>
                  </label>
                </>
              ) : null}
              <label className="block text-sm font-medium">Answer explanation (optional)
                <textarea value={question.explanation || ""} onChange={(event) => updateQuestion(questionIndex, { explanation: event.target.value })} rows={2} maxLength={2000} className={`${field} mt-2`} />
              </label>
            </section>
          ))}
        </section> : null}
        <div className="flex flex-wrap justify-between gap-3">
          <button type="button" onClick={onDelete} className={`${button} border-red-200 text-red-700`}>{isNew ? "Discard draft" : `Delete ${isQuiz ? "quiz" : "exercise"}`}</button>
          <button type="button" onClick={save} className="rounded-[6px] bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white">Save {isQuiz ? "quiz" : "exercise"}</button>
        </div>
      </div>
    </div>
  );
}

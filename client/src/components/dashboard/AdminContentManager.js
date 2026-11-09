"use client";

import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";
import { notifyApiContentChanged } from "@/lib/useApiContent";
import { PageContainer } from "@/components/dashboard/DashboardShell";
import CourseDataEditor from "@/components/dashboard/CourseDataEditor";

const TYPES = [
  ["course", "Learner courses"],
  ["career-track", "Career tracks"],
  ["project", "Projects"],
  ["exam", "Practice exams"],
  ["public-course", "Public courses"],
  ["public-career-path", "Public career paths"],
  ["study-resource", "Study kit resources"],
  ["flashcard-deck", "Flashcard decks"],
  ["config", "App configuration"],
];
const panel = "rounded-[14px] bg-white p-5 shadow-[0_4px_16px_rgba(15,23,42,0.07)]";
const field = "w-full rounded-[6px] border border-[#D5D9DF] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#2563EB]";

function Feedback({ error, message }) {
  if (error) return <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>;
  if (message) return <p role="status" className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">{message}</p>;
  return null;
}

function SiteSettings() {
  const [record, setRecord] = useState(null);
  const [emails, setEmails] = useState([]);
  const [phones, setPhones] = useState([]);
  const [emailDraft, setEmailDraft] = useState("");
  const [phoneDraft, setPhoneDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest("/api/admin/content/config")
      .then(({ items }) => {
        const siteConfig = items.find((item) => item.slug === "siteConfig");
        if (!siteConfig) throw new Error("The site configuration record was not found.");
        const value = siteConfig.data?.value;
        if (!value || typeof value !== "object" || Array.isArray(value)) {
          throw new Error("The site configuration record has an invalid shape.");
        }
        if (active) {
          setRecord(siteConfig);
          setEmails(Array.isArray(value.contactEmails) ? value.contactEmails : value.email ? [value.email] : []);
          setPhones(Array.isArray(value.contactPhones) ? value.contactPhones : value.phone ? [value.phone] : []);
        }
      })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function addPhone(event) {
    event.preventDefault();
    const phone = phoneDraft.trim();
    if (!phone || phones.includes(phone)) return;
    setPhones((current) => [...current, phone]);
    setPhoneDraft("");
    setMessage("");
  }

  async function save(event) {
    event.preventDefault();
    if (!record) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const value = {
        ...record.data.value,
        email: emails[0] || "",
        contactEmails: emails,
        phone: phones[0] || "",
        contactPhones: phones,
      };
      const result = await apiRequest("/api/admin/content/config/siteConfig", {
        method: "PUT",
        body: JSON.stringify({
          title: record.title,
          data: { ...record.data, value },
          published: record.published,
          accessLevel: record.access_level,
        }),
      });
      setRecord(result.item);
      setMessage("Site contact settings saved to the database.");
      window.dispatchEvent(new Event("skillvexa:site-config-updated"));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <section className={panel}><p className="py-8 text-sm text-[#748190]">Loading site settings…</p></section>;

  return (
    <form onSubmit={save} className={`${panel} max-w-4xl space-y-6 p-6 sm:p-7`}>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">Public site</p>
        <h2 className="mt-1 text-xl font-semibold">Displayed contact details</h2>
        <p className="mt-1 text-sm text-[#748190]">Manage the email addresses and phone numbers shown across the public site.</p>
      </div>
      <Feedback error={error} message={message} />
      <section className="space-y-4 rounded-lg border border-[#E5E7EB] p-4 sm:p-5">
        <div>
          <h3 className="text-sm font-semibold text-[#0F172A]">Contact emails</h3>
          <p className="mt-1 text-xs text-[#748190]">Add or remove addresses displayed to visitors.</p>
        </div>
        <ul className="mt-3 space-y-2">
          {emails.map((email) => (
            <li key={email} className="flex items-center gap-3 rounded-md border border-[#E5E7EB] px-3 py-2">
              <span className="min-w-0 flex-1 break-all text-sm">{email}</span>
              <button type="button" onClick={() => { setEmails((current) => current.filter((item) => item !== email)); setMessage(""); }} className="shrink-0 rounded border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700">Remove</button>
            </li>
          ))}
          {!emails.length ? <li className="text-sm text-[#748190]">No contact emails are displayed.</li> : null}
        </ul>
        <div className="flex flex-col items-end gap-3 sm:flex-row">
          <label htmlFor="admin-site-email-draft" className="w-full text-sm font-medium">Add email address
            <input id="admin-site-email-draft" type="email" value={emailDraft} onChange={(event) => setEmailDraft(event.target.value)} placeholder="name@example.com" className={`${field} mt-2 min-w-0`} />
          </label>
          <button type="button" onClick={() => {
            const input = document.getElementById("admin-site-email-draft");
            const email = emailDraft.trim();
            if (!email || !input?.reportValidity()) return;
            if (!emails.includes(email)) setEmails((current) => [...current, email]);
            setEmailDraft("");
            setMessage("");
          }} id="admin-site-email-add" className="h-10 rounded-[5px] border border-[#D5D9DF] px-4 text-sm font-semibold">Add email</button>
        </div>
      </section>
      <section className="space-y-4 rounded-lg border border-[#E5E7EB] p-4 sm:p-5">
        <div>
          <h3 className="text-sm font-semibold text-[#0F172A]">Phone numbers</h3>
          <p className="mt-1 text-xs text-[#748190]">Add or remove phone contacts displayed to visitors.</p>
        </div>
        <ul className="mt-3 space-y-2">
          {phones.map((phone) => (
            <li key={phone} className="flex items-center gap-3 rounded-md border border-[#E5E7EB] px-3 py-2">
              <span className="min-w-0 flex-1 break-all text-sm">{phone}</span>
              <button type="button" onClick={() => { setPhones((current) => current.filter((item) => item !== phone)); setMessage(""); }} className="shrink-0 rounded border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700">Remove</button>
            </li>
          ))}
          {!phones.length ? <li className="text-sm text-[#748190]">No phone numbers are displayed.</li> : null}
        </ul>
        <div className="flex flex-col items-end gap-3 sm:flex-row">
          <label htmlFor="admin-site-phone-draft" className="w-full text-sm font-medium">Add phone number
            <input id="admin-site-phone-draft" type="tel" value={phoneDraft} onChange={(event) => setPhoneDraft(event.target.value)} placeholder="+1 555 010 1234" className={`${field} mt-2 min-w-0`} />
          </label>
          <button type="button" onClick={() => {
            const phone = phoneDraft.trim();
            if (phone && !phones.includes(phone)) setPhones((current) => [...current, phone]);
            setPhoneDraft("");
            setMessage("");
          }} className="h-10 rounded-[5px] border border-[#D5D9DF] px-4 text-sm font-semibold">Add phone</button>
        </div>
      </section>
      <button type="submit" disabled={!record || saving} className="h-11 rounded-[5px] bg-[#2563EB] px-5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Saving…" : "Save site settings"}</button>
    </form>
  );
}

function ContentManager() {
  const [type, setType] = useState(TYPES[0][0]);
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [data, setData] = useState("{}");
  const [published, setPublished] = useState(true);
  const [accessLevel, setAccessLevel] = useState("free");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [mediaAction, setMediaAction] = useState("");
  const [hasUnsavedCourseChanges, setHasUnsavedCourseChanges] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await apiRequest(`/api/admin/content/${encodeURIComponent(type)}`);
      setItems(result.items);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [type]);

  useEffect(() => {
    const timer = window.setTimeout(load, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  function reset() {
    setSelected(null);
    setSlug("");
    setTitle("");
    setData("{}");
    setPublished(true);
    setAccessLevel("free");
    setMessage("");
    setHasUnsavedCourseChanges(false);
  }

  function edit(item) {
    setSelected(item.slug);
    setSlug(item.slug);
    setTitle(item.title);
    setData(JSON.stringify(item.data ?? {}, null, 2));
    setPublished(item.published);
    setAccessLevel(item.access_level || "free");
    setMessage("");
    setHasUnsavedCourseChanges(false);
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      let parsed;
      try {
        parsed = JSON.parse(data);
      } catch {
        throw new Error("Data must be valid JSON.");
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Data must be a JSON object.");
      }
      const payload = JSON.stringify({ slug, title, data: parsed, published, accessLevel });
      const result = await apiRequest(
        selected
          ? `/api/admin/content/${encodeURIComponent(type)}/${encodeURIComponent(selected)}`
          : `/api/admin/content/${encodeURIComponent(type)}`,
        { method: selected ? "PUT" : "POST", body: payload },
      );
      notifyApiContentChanged(type);
      if (type === "config") window.dispatchEvent(new Event("skillvexa:site-config-updated"));
      setMessage(selected ? "Content updated." : "Content created.");
      setSelected(result.item.slug);
      setSlug(result.item.slug);
      setHasUnsavedCourseChanges(false);
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function persistData(nextData, successMessage) {
    const result = await apiRequest(
      `/api/admin/content/${encodeURIComponent(type)}/${encodeURIComponent(selected)}`,
      {
        method: "PUT",
        body: JSON.stringify({ title, data: nextData, published, accessLevel }),
      },
    );
    setData(JSON.stringify(result.item.data, null, 2));
    notifyApiContentChanged(type);
    setMessage(successMessage);
    await load();
  }

  async function uploadMedia({ file, itemId = "", setCourseImage = false, imageOnly = false } = {}) {
    if (!selected) {
      setError("Save the course before uploading its materials.");
      return;
    }
    if (!(file instanceof File)) {
      setError("Choose a file to upload.");
      return;
    }
    if (hasUnsavedCourseChanges) {
      setError("Save your course changes before uploading or removing files.");
      return;
    }
    const extension = file.name.split(".").pop()?.toLowerCase();
    const imageFormats = ["jpg", "jpeg", "png", "webp"];
    const resourceType = imageFormats.includes(extension)
      ? "image"
      : ["mp4", "webm"].includes(extension)
        ? "video"
        : "raw";
    const allowedFormats = imageOnly
      ? imageFormats
      : [...imageFormats, "mp4", "webm", "pdf", "zip", "docx", "xlsx", "pptx", "txt"];
    if (!allowedFormats.includes(extension)) {
      setError(`Choose one of these supported file types: ${allowedFormats.join(", ")}.`);
      return;
    }
    setUploadingMedia(true);
    setError("");
    setMessage("");
    try {
      const basePath = `/api/admin/content/${encodeURIComponent(type)}/${encodeURIComponent(selected)}/media`;
      const { cloudName, apiKey, folder } = await apiRequest(`${basePath}/upload-config`);
      const timestamp = Math.floor(Date.now() / 1000);
      const publicId = `${folder}/${crypto.randomUUID()}`;
      const paramsToSign = { folder, public_id: publicId, timestamp };
      const { signature } = await apiRequest(`${basePath}/signature`, {
        method: "POST",
        body: JSON.stringify({ paramsToSign }),
      });
      const formData = new FormData();
      formData.append("file", file);
      formData.append("api_key", apiKey);
      formData.append("folder", folder);
      formData.append("public_id", publicId);
      formData.append("timestamp", String(timestamp));
      formData.append("signature", signature);

      let uploadResponse;
      try {
        uploadResponse = await fetch(
          `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/upload`,
          { method: "POST", body: formData },
        );
      } catch (requestError) {
        throw new Error(requestError instanceof Error ? requestError.message : "Cloudinary could not be reached.");
      }
      const cloudAsset = await uploadResponse.json().catch(() => null);
      if (!uploadResponse.ok || typeof cloudAsset?.public_id !== "string") {
        throw new Error(cloudAsset?.error?.message || "Cloudinary could not upload this file.");
      }
      const { data: updatedData } = await apiRequest(`${basePath}/complete`, {
        method: "POST",
        body: JSON.stringify({
          publicId: cloudAsset.public_id,
          resourceType: cloudAsset.resource_type,
          itemId,
          setCourseImage,
          disableDownload: disableDownload && resourceType === "video",
        }),
      });
      setData(JSON.stringify(updatedData, null, 2));
      notifyApiContentChanged(type);
      setMessage("File uploaded securely to Cloudinary.");
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setUploadingMedia(false);
    }
  }

  async function setCourseImage(asset) {
    setMediaAction(asset.id);
    setError("");
    setMessage("");
    try {
      const parsed = JSON.parse(data);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Course data must be a JSON object.");
      }
      await persistData({ ...parsed, image: asset.url }, "Course image updated.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setMediaAction("");
    }
  }

  async function removeMedia(asset) {
    if (!window.confirm(`Remove ${asset.fileName} from this course and delete its stored file?`)) return;
    setMediaAction(asset.id);
    setError("");
    setMessage("");
    try {
      const { data: updatedData } = await apiRequest(
        `/api/admin/content/${encodeURIComponent(type)}/${encodeURIComponent(selected)}/media/${encodeURIComponent(asset.id)}`,
        { method: "DELETE" },
      );
      setData(JSON.stringify(updatedData, null, 2));
      notifyApiContentChanged(type);
      setMessage("Course material removed.");
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setMediaAction("");
    }
  }

  async function remove(item) {
    if (!window.confirm(`Delete “${item.title}”? This cannot be undone.`)) return;
    setError("");
    setMessage("");
    try {
      await apiRequest(`/api/admin/content/${encodeURIComponent(type)}/${encodeURIComponent(item.slug)}`, { method: "DELETE" });
      notifyApiContentChanged(type);
      if (type === "config") window.dispatchEvent(new Event("skillvexa:site-config-updated"));
      if (selected === item.slug) reset();
      setMessage("Content deleted.");
      await load();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  let mediaItems = [];
  let parsedData = {};
  try {
    const parsed = JSON.parse(data);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) parsedData = parsed;
    if (Array.isArray(parsed?.materials)) mediaItems = parsed.materials;
  } catch {
    mediaItems = [];
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(260px,0.72fr)_minmax(0,1.5fr)] xl:gap-8">
      <section className={panel}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <label className="text-sm font-semibold">Content collection
            <select value={type} onChange={(event) => { setType(event.target.value); reset(); }} className={`${field} mt-2 min-w-[230px]`}>
              {TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <button type="button" onClick={reset} className="h-10 rounded-[5px] bg-[#2563EB] px-4 text-sm font-semibold text-white">New record</button>
        </div>
        <Feedback error={error} message={message} />
        {loading ? <p className="py-8 text-sm text-[#748190]">Loading content…</p> : items.length ? (
          <ul className="mt-4 divide-y divide-[#EEF0F3]">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-3">
                <button type="button" onClick={() => edit(item)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-semibold">{item.title}</span>
                  <span className="block truncate text-xs text-[#748190]">{item.slug} · {item.published ? "Published" : "Draft"} · {item.access_level === "premium" ? "Premium" : "Free"}</span>
                </button>
                <button type="button" onClick={() => edit(item)} className="rounded border border-[#D5D9DF] px-3 py-1.5 text-xs font-medium">Edit</button>
                <button type="button" onClick={() => remove(item)} className="rounded border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700">Delete</button>
              </li>
            ))}
          </ul>
        ) : <p className="py-8 text-sm text-[#748190]">No content in this collection yet.</p>}
      </section>

      <form onSubmit={save} className={`${panel} space-y-6 p-6 sm:p-7`}>
        <div className="border-b border-[#EEF0F3] pb-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">{selected ? "Update database content" : "Add database content"}</p>
          <h2 className="mt-1 text-xl font-semibold">{selected ? "Edit record" : "Create record"}</h2>
          <p className="mt-1 text-sm text-[#748190]">Enter the record details, configure its content, then choose its visibility.</p>
        </div>
        <section className="space-y-4 rounded-lg border border-[#E5E7EB] bg-[#FAFBFC] p-4 sm:p-5">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">Record identity</h3>
            <p className="mt-1 text-xs text-[#748190]">Set the URL identifier and the title shown to visitors.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium">Slug
              <input required value={slug} onChange={(event) => { setSlug(event.target.value); setHasUnsavedCourseChanges(true); }} disabled={Boolean(selected)} pattern="[A-Za-z0-9][A-Za-z0-9._-]*" maxLength={180} className={`${field} mt-2 disabled:bg-[#F3F5F8]`} />
              <span className="mt-1.5 block text-xs font-normal text-[#748190]">Letters, numbers, dots, underscores, and hyphens.</span>
            </label>
            <label className="block text-sm font-medium">Title
              <input required value={title} onChange={(event) => { setTitle(event.target.value); setHasUnsavedCourseChanges(true); }} maxLength={240} className={`${field} mt-2`} />
            </label>
          </div>
        </section>
        {["course", "public-course"].includes(type) ? (
          <>
            <CourseDataEditor
              key={`${type}-${selected || "new"}`}
              value={parsedData}
              onChange={(nextData) => {
                setData(JSON.stringify(nextData, null, 2));
                setHasUnsavedCourseChanges(true);
              }}
              onUpload={uploadMedia}
              onSetCourseImage={setCourseImage}
              onRemoveMedia={removeMedia}
              mediaItems={mediaItems}
              uploadingMedia={uploadingMedia}
              mediaAction={mediaAction}
              canManageMedia={!hasUnsavedCourseChanges}
              courseType={type}
              courseSlug={selected}
            />
          </>
        ) : (
          <section className="space-y-3 rounded-lg border border-[#E5E7EB] p-4 sm:p-5">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A]">Record content</h3>
              <p className="mt-1 text-xs text-[#748190]">Provide the data object for this record as valid JSON.</p>
            </div>
            <label className="block text-sm font-medium">Record data (JSON object)
              <textarea required value={data} onChange={(event) => setData(event.target.value)} rows={18} spellCheck={false} className={`${field} mt-2 resize-y font-mono text-xs leading-6`} />
            </label>
          </section>
        )}
        <section className="grid gap-4 rounded-lg border border-[#E5E7EB] p-4 sm:grid-cols-2 sm:p-5">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">Access and visibility</h3>
            <p className="mt-1 text-xs text-[#748190]">Choose who can access this record and whether it is live.</p>
          </div>
          <div className="space-y-4">
            <label className="block text-sm font-medium">Access level
              <select value={accessLevel} onChange={(event) => { setAccessLevel(event.target.value); setHasUnsavedCourseChanges(true); }} className={`${field} mt-2`}>
                <option value="free">Free</option>
                <option value="premium">Premium — active paid subscription required</option>
              </select>
            </label>
            <label className="flex min-h-11 items-center gap-3 rounded-md bg-[#F8FAFC] px-3 text-sm font-medium">
              <input type="checkbox" checked={published} onChange={(event) => { setPublished(event.target.checked); setHasUnsavedCourseChanges(true); }} className="h-4 w-4 accent-[#2563EB]" />
              Published and visible to users
            </label>
          </div>
        </section>
        <div className="flex flex-wrap gap-3 border-t border-[#EEF0F3] pt-5">
          <button type="submit" disabled={saving} className="h-10 rounded-[5px] bg-[#2563EB] px-6 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Saving…" : selected ? "Save changes" : "Create record"}</button>
          {selected ? <button type="button" onClick={reset} className="h-10 rounded-[5px] border border-[#D5D9DF] px-5 text-sm">Cancel edit</button> : null}
        </div>
      </form>
    </div>
  );
}

function UserManager() {
  const [users, setUsers] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const load = useCallback(async () => {
    try {
      setUsers((await apiRequest("/api/admin/users?limit=200")).items);
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(load, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function update(user, patch) {
    setBusy(user.id);
    setError("");
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(user.id)}`, { method: "PATCH", body: JSON.stringify(patch) });
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  }
  async function remove(user) {
    if (!window.confirm(`Permanently delete the account for ${user.email}?`)) return;
    setBusy(user.id);
    setError("");
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(user.id)}`, { method: "DELETE" });
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  }

  return <section className={panel}>
    <h2 className="text-lg font-semibold">User accounts</h2>
    <p className="mt-1 text-sm text-[#748190]">Review accounts, promote administrators, or remove accounts. Your own account cannot be deleted here.</p>
    <Feedback error={error} />
    <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm">
      <thead><tr className="border-b text-xs uppercase text-[#748190]"><th className="py-3">User</th><th>Email</th><th>Verification</th><th>Role</th><th /></tr></thead>
      <tbody>{users.map((user) => <tr key={user.id} className="border-b border-[#EEF0F3]">
        <td className="py-3 font-medium">{user.name}</td><td>{user.email}</td><td>{user.email_verified_at ? "Verified" : "Pending"}</td>
        <td><select disabled={busy === user.id} value={user.role} onChange={(event) => update(user, { role: event.target.value })} className="rounded border border-[#D5D9DF] px-2 py-1"><option value="student">Student</option><option value="admin">Admin</option></select></td>
        <td className="text-right"><button type="button" disabled={busy === user.id} onClick={() => remove(user)} className="text-xs font-medium text-red-700 disabled:opacity-50">Delete</button></td>
      </tr>)}</tbody>
    </table></div>
  </section>;
}

function ContactManager() {
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try { setMessages((await apiRequest("/api/admin/contact-messages")).items); setError(""); }
    catch (requestError) { setError(requestError.message); }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(load, 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  async function update(id, status) {
    try {
      await apiRequest(`/api/admin/contact-messages/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ status }) });
      await load();
    } catch (requestError) { setError(requestError.message); }
  }
  async function remove(message) {
    if (!window.confirm("Delete this contact submission?")) return;
    try { await apiRequest(`/api/admin/contact-messages/${encodeURIComponent(message.id)}`, { method: "DELETE" }); await load(); }
    catch (requestError) { setError(requestError.message); }
  }
  return <section className={panel}><h2 className="text-lg font-semibold">Contact inbox</h2><Feedback error={error} />
    <ul className="mt-4 space-y-3">{messages.map((message) => <li key={message.id} className="rounded-lg border border-[#E5E7EB] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{message.subject || "Contact message"}</p><p className="text-xs text-[#748190]">{message.name} · {message.email}</p></div>
        <div className="flex items-center gap-2"><select value={message.status} onChange={(event) => update(message.id, event.target.value)} className="rounded border border-[#D5D9DF] px-2 py-1 text-xs"><option value="new">New</option><option value="in_progress">In progress</option><option value="closed">Closed</option></select><button type="button" onClick={() => remove(message)} className="text-xs text-red-700">Delete</button></div>
      </div><p className="mt-3 whitespace-pre-wrap text-sm text-[#545C69]">{message.message}</p>
    </li>)}</ul>
  </section>;
}

function QuizSubmissions() {
  const [submissions, setSubmissions] = useState([]);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try { setSubmissions((await apiRequest("/api/admin/career-quiz/submissions")).items); setError(""); }
    catch (requestError) { setError(requestError.message); }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(load, 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  async function remove(id) {
    if (!window.confirm("Delete this quiz submission?")) return;
    try { await apiRequest(`/api/admin/career-quiz/submissions/${encodeURIComponent(id)}`, { method: "DELETE" }); await load(); }
    catch (requestError) { setError(requestError.message); }
  }
  return <section className={panel}><h2 className="text-lg font-semibold">Career quiz submissions</h2><Feedback error={error} />
    <ul className="mt-4 divide-y divide-[#EEF0F3]">{submissions.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div><p className="font-medium">{item.name} · {item.email}</p><p className="text-xs text-[#748190]">Matched: {item.match_title} · {new Date(item.created_at).toLocaleString()}</p></div>
      <button type="button" onClick={() => remove(item.id)} className="text-xs text-red-700">Delete</button>
    </li>)}</ul>
  </section>;
}

function CommunityModeration() {
  const [posts, setPosts] = useState([]);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try { setPosts((await apiRequest("/api/admin/community/posts?limit=200")).items); setError(""); }
    catch (requestError) { setError(requestError.message); }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(load, 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  async function remove(post) {
    if (!window.confirm(`Remove this ${post.kind} post by ${post.author}?`)) return;
    try {
      await apiRequest(`/api/admin/community/posts/${encodeURIComponent(post.id)}`, { method: "DELETE" });
      await load();
    } catch (requestError) { setError(requestError.message); }
  }
  return <section className={panel}><h2 className="text-lg font-semibold">Community moderation</h2><Feedback error={error} />
    <ul className="mt-4 divide-y divide-[#EEF0F3]">{posts.map((post) => <li key={post.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
      <div className="min-w-0 flex-1"><p className="text-xs font-semibold uppercase text-[#2563EB]">{post.kind}{post.channel_slug ? ` · #${post.channel_slug}` : ""}</p>
        <p className="mt-1 font-semibold">{post.title || post.author}</p><p className="mt-1 whitespace-pre-wrap text-sm text-[#545C69]">{post.body}</p>
        <p className="mt-1 text-xs text-[#748190]">{post.author} · {post.author_email} · {new Date(post.created_at).toLocaleString()}</p></div>
      <button type="button" onClick={() => remove(post)} className="text-xs font-medium text-red-700">Remove</button>
    </li>)}</ul>
  </section>;
}

export default function AdminContentManager() {
  const [tab, setTab] = useState("Content");
  const tabs = ["Content", "Site settings", "Users", "Contact inbox", "Career quiz", "Community"];
  return <PageContainer>
    <header className="mb-6"><p className="text-sm font-semibold uppercase tracking-wide text-[#2563EB]">Administration</p><h1 className="mt-1 text-3xl font-semibold">Content & records</h1><p className="mt-2 text-sm text-[#748190]">Manage database-backed content, users, contact submissions and career quiz leads.</p></header>
    <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Administration sections">
      {tabs.map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === item ? "bg-[#2563EB] text-white" : "bg-white text-[#545C69]"}`}>{item}</button>)}
    </div>
    {tab === "Content" ? <ContentManager /> : tab === "Site settings" ? <SiteSettings /> : tab === "Users" ? <UserManager /> : tab === "Contact inbox" ? <ContactManager /> : tab === "Career quiz" ? <QuizSubmissions /> : <CommunityModeration />}
  </PageContainer>;
}

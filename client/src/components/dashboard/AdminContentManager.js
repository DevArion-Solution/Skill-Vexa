"use client";

import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";
import { notifyApiContentChanged } from "@/lib/useApiContent";
import { PageContainer } from "@/components/dashboard/DashboardShell";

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
  }

  function edit(item) {
    setSelected(item.slug);
    setSlug(item.slug);
    setTitle(item.title);
    setData(JSON.stringify(item.data ?? {}, null, 2));
    setPublished(item.published);
    setAccessLevel(item.access_level || "free");
    setMessage("");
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
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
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

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(360px,0.9fr)]">
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3">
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

      <form onSubmit={save} className={`${panel} space-y-4`}>
        <h2 className="text-lg font-semibold">{selected ? "Edit record" : "Create record"}</h2>
        <label className="block text-sm font-medium">Slug
          <input required value={slug} onChange={(event) => setSlug(event.target.value)} disabled={Boolean(selected)} pattern="[A-Za-z0-9][A-Za-z0-9._-]*" maxLength={180} className={`${field} mt-2 disabled:bg-[#F3F5F8]`} />
        </label>
        <label className="block text-sm font-medium">Title
          <input required value={title} onChange={(event) => setTitle(event.target.value)} maxLength={240} className={`${field} mt-2`} />
        </label>
        <label className="block text-sm font-medium">Record data (JSON object)
          <textarea required value={data} onChange={(event) => setData(event.target.value)} rows={18} spellCheck={false} className={`${field} mt-2 resize-y font-mono text-xs`} />
        </label>
        <label className="block text-sm font-medium">Access level
          <select value={accessLevel} onChange={(event) => setAccessLevel(event.target.value)} className={`${field} mt-2`}>
            <option value="free">Free</option>
            <option value="premium">Premium — active paid subscription required</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} /> Published</label>
        <div className="flex gap-3">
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
  const tabs = ["Content", "Users", "Contact inbox", "Career quiz", "Community"];
  return <PageContainer>
    <header className="mb-6"><p className="text-sm font-semibold uppercase tracking-wide text-[#2563EB]">Administration</p><h1 className="mt-1 text-3xl font-semibold">Content & records</h1><p className="mt-2 text-sm text-[#748190]">Manage database-backed content, users, contact submissions and career quiz leads.</p></header>
    <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Administration sections">
      {tabs.map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === item ? "bg-[#2563EB] text-white" : "bg-white text-[#545C69]"}`}>{item}</button>)}
    </div>
    {tab === "Content" ? <ContentManager /> : tab === "Users" ? <UserManager /> : tab === "Contact inbox" ? <ContactManager /> : tab === "Career quiz" ? <QuizSubmissions /> : <CommunityModeration />}
  </PageContainer>;
}

import { useState } from "react";

const initialEntries = [
  {
    id: "e1",
    version: "3.2.0",
    date: "2026-02-28",
    tag: "Latest",
    status: "published",
    items: [
      { id: "i1", type: "new", title: "AI-Powered Search", description: "Semantic search across your entire workspace with natural language queries." },
      { id: "i2", type: "new", title: "Collaborative Canvases", description: "Real-time infinite canvases with multiplayer cursors and sticky notes." },
      { id: "i3", type: "improved", title: "Dashboard Performance", description: "Reduced initial load time by 62% through lazy hydration." },
      { id: "i4", type: "fixed", title: "Export Formatting", description: "Resolved PDF exports dropping custom fonts on page breaks." },
    ],
  },
  {
    id: "e2",
    version: "3.1.4",
    date: "2026-02-14",
    tag: "",
    status: "published",
    items: [
      { id: "i5", type: "improved", title: "Keyboard Navigation", description: "Full keyboard accessibility across all modal dialogs." },
      { id: "i6", type: "fixed", title: "Notification Badges", description: "Fixed badge count not updating in real-time across devices." },
    ],
  },
  {
    id: "e3",
    version: "3.2.1",
    date: "2026-03-05",
    tag: "",
    status: "draft",
    items: [
      { id: "i7", type: "new", title: "Bulk Actions", description: "Select multiple items and perform batch operations." },
      { id: "i8", type: "fixed", title: "Memory Leak in Editor", description: "Fixed gradual memory increase during long editing sessions." },
    ],
  },
];

const typeConfig = {
  new: { label: "New", color: "#10b981", bg: "rgba(16,185,129,0.1)", border: "rgba(16,185,129,0.25)" },
  improved: { label: "Improved", color: "#6366f1", bg: "rgba(99,102,241,0.1)", border: "rgba(99,102,241,0.25)" },
  fixed: { label: "Fixed", color: "#f59e0b", bg: "rgba(245,158,11,0.1)", border: "rgba(245,158,11,0.25)" },
  deprecated: { label: "Deprecated", color: "#ef4444", bg: "rgba(239,68,68,0.1)", border: "rgba(239,68,68,0.25)" },
};

const uid = () => Math.random().toString(36).slice(2, 9);

// Icons as inline SVGs
const Icons = {
  Plus: () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>,
  Trash: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>,
  Edit: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>,
  Check: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>,
  X: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>,
  Grip: () => <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" opacity="0.3"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>,
  Eye: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>,
  ChevronDown: () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="6 9 12 15 18 9"/></svg>,
  Copy: () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>,
  Send: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>,
};

export default function ChangelogAdmin() {
  const [entries, setEntries] = useState(initialEntries);
  const [selectedId, setSelectedId] = useState("e1");
  const [editingEntry, setEditingEntry] = useState(null);
  const [showNewItem, setShowNewItem] = useState(false);
  const [newItem, setNewItem] = useState({ type: "new", title: "", description: "" });
  const [toast, setToast] = useState(null);
  const [showPreview, setShowPreview] = useState(false);

  const selected = entries.find((e) => e.id === selectedId);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  const addEntry = () => {
    const entry = {
      id: uid(),
      version: "",
      date: new Date().toISOString().split("T")[0],
      tag: "",
      status: "draft",
      items: [],
    };
    setEntries([entry, ...entries]);
    setSelectedId(entry.id);
    setEditingEntry({ version: "", date: entry.date, tag: "" });
  };

  const updateEntryMeta = () => {
    if (!editingEntry) return;
    setEntries(entries.map((e) =>
      e.id === selectedId ? { ...e, ...editingEntry } : e
    ));
    setEditingEntry(null);
    showToast("Release updated");
  };

  const deleteEntry = (id) => {
    const next = entries.filter((e) => e.id !== id);
    setEntries(next);
    if (selectedId === id) setSelectedId(next[0]?.id || null);
    showToast("Release deleted");
  };

  const toggleStatus = (id) => {
    setEntries(entries.map((e) =>
      e.id === id ? { ...e, status: e.status === "published" ? "draft" : "published" } : e
    ));
    const entry = entries.find((e) => e.id === id);
    showToast(entry.status === "published" ? "Moved to draft" : "Published!");
  };

  const addItem = () => {
    if (!newItem.title.trim()) return;
    const item = { ...newItem, id: uid() };
    setEntries(entries.map((e) =>
      e.id === selectedId ? { ...e, items: [...e.items, item] } : e
    ));
    setNewItem({ type: "new", title: "", description: "" });
    setShowNewItem(false);
    showToast("Change added");
  };

  const deleteItem = (itemId) => {
    setEntries(entries.map((e) =>
      e.id === selectedId ? { ...e, items: e.items.filter((i) => i.id !== itemId) } : e
    ));
  };

  const duplicateEntry = (id) => {
    const src = entries.find((e) => e.id === id);
    if (!src) return;
    const dup = {
      ...src,
      id: uid(),
      version: src.version + "-copy",
      status: "draft",
      items: src.items.map((i) => ({ ...i, id: uid() })),
    };
    const idx = entries.findIndex((e) => e.id === id);
    const next = [...entries];
    next.splice(idx + 1, 0, dup);
    setEntries(next);
    setSelectedId(dup.id);
    showToast("Release duplicated");
  };

  return (
    <div style={{ minHeight: "100vh", background: "#09090b", color: "#e4e4e7", fontFamily: "'DM Sans', sans-serif", display: "flex" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;1,9..40,300&family=JetBrains+Mono:wght@400;500&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        input, textarea, select { font-family: 'DM Sans', sans-serif; }
        ::-webkit-scrollbar { width: 5px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #27272a; border-radius: 10px; }

        .sidebar { width: 320px; min-width: 320px; border-right: 1px solid #18181b; display: flex; flex-direction: column; height: 100vh; position: sticky; top: 0; }
        .sidebar-header { padding: 20px 20px 16px; border-bottom: 1px solid #18181b; }
        .sidebar-title { font-size: 15px; font-weight: 600; color: #fafafa; display: flex; align-items: center; gap: 8px; }
        .sidebar-title span { font-family: 'JetBrains Mono', monospace; font-size: 10px; background: rgba(99,102,241,0.12); color: #818cf8; padding: 2px 8px; border-radius: 100px; font-weight: 500; }
        .sidebar-list { flex: 1; overflow-y: auto; padding: 8px; }

        .release-card {
          padding: 14px 16px;
          border-radius: 10px;
          cursor: pointer;
          transition: all 0.15s ease;
          border: 1px solid transparent;
          margin-bottom: 2px;
        }
        .release-card:hover { background: #111113; }
        .release-card.active { background: #13131a; border-color: #27272a; }
        .release-card-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
        .release-version { font-family: 'JetBrains Mono', monospace; font-size: 14px; font-weight: 500; color: #fafafa; }
        .release-date { font-size: 12px; color: #52525b; }
        .release-meta { display: flex; align-items: center; gap: 6px; }
        .status-dot { width: 7px; height: 7px; border-radius: 50%; }
        .status-dot.published { background: #10b981; }
        .status-dot.draft { background: #52525b; }
        .release-status { font-size: 11px; color: #71717a; text-transform: capitalize; }
        .release-count { font-size: 11px; color: #52525b; }

        .main { flex: 1; overflow-y: auto; height: 100vh; }
        .main-header { padding: 24px 32px 20px; border-bottom: 1px solid #18181b; display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; position: sticky; top: 0; background: #09090b; z-index: 10; }
        .main-header-left h2 { font-size: 20px; font-weight: 600; color: #fafafa; letter-spacing: -0.02em; }
        .main-header-left p { font-size: 13px; color: #52525b; margin-top: 4px; }
        .main-actions { display: flex; gap: 8px; align-items: center; flex-shrink: 0; }

        .btn {
          font-family: 'DM Sans', sans-serif;
          font-size: 13px;
          font-weight: 500;
          padding: 8px 16px;
          border-radius: 8px;
          border: 1px solid #27272a;
          background: transparent;
          color: #a1a1aa;
          cursor: pointer;
          transition: all 0.15s ease;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          white-space: nowrap;
        }
        .btn:hover { border-color: #3f3f46; color: #e4e4e7; }
        .btn-primary { background: #fafafa; color: #09090b; border-color: #fafafa; }
        .btn-primary:hover { background: #e4e4e7; border-color: #e4e4e7; }
        .btn-sm { padding: 5px 10px; font-size: 12px; border-radius: 6px; }
        .btn-ghost { border-color: transparent; }
        .btn-ghost:hover { background: #18181b; border-color: transparent; }
        .btn-danger:hover { border-color: #7f1d1d; color: #fca5a5; background: rgba(239,68,68,0.08); }
        .btn-success { background: #10b981; color: #fff; border-color: #10b981; }
        .btn-success:hover { background: #059669; border-color: #059669; }

        .main-content { padding: 24px 32px; }

        .meta-grid {
          display: grid;
          grid-template-columns: 1fr 1fr 1fr;
          gap: 12px;
          margin-bottom: 32px;
        }

        .field-group { display: flex; flex-direction: column; gap: 6px; }
        .field-label { font-size: 11px; font-weight: 500; color: #52525b; text-transform: uppercase; letter-spacing: 0.06em; font-family: 'JetBrains Mono', monospace; }
        .field-value {
          font-size: 14px;
          padding: 10px 14px;
          border-radius: 8px;
          border: 1px solid #1e1e22;
          background: #0f0f12;
          color: #e4e4e7;
          outline: none;
          transition: border-color 0.15s;
        }
        .field-value:focus { border-color: #6366f1; }
        .field-value::placeholder { color: #3f3f46; }
        select.field-value { cursor: pointer; appearance: none; -webkit-appearance: none; background-image: url("data:image/svg+xml,%3Csvg width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2371717a' stroke-width='2.5' stroke-linecap='round' xmlns='http://www.w3.org/2000/svg'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 12px center; padding-right: 32px; }
        .field-static { font-size: 14px; color: #a1a1aa; padding: 10px 0; }

        .section-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 16px;
        }
        .section-title { font-size: 13px; font-weight: 600; color: #71717a; text-transform: uppercase; letter-spacing: 0.05em; font-family: 'JetBrains Mono', monospace; }

        .item-row {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          padding: 14px 16px;
          border-radius: 10px;
          border: 1px solid #1a1a1e;
          background: #0c0c0f;
          margin-bottom: 6px;
          transition: all 0.15s;
          group: true;
        }
        .item-row:hover { border-color: #27272a; background: #0f0f13; }
        .item-grip { padding-top: 3px; cursor: grab; opacity: 0.4; }
        .item-body { flex: 1; min-width: 0; }
        .item-top { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
        .item-title { font-size: 14px; font-weight: 500; color: #e4e4e7; }
        .item-desc { font-size: 13px; color: #52525b; line-height: 1.5; }
        .item-actions { display: flex; gap: 2px; opacity: 0; transition: opacity 0.15s; flex-shrink: 0; padding-top: 2px; }
        .item-row:hover .item-actions { opacity: 1; }

        .new-item-form {
          padding: 16px;
          border-radius: 10px;
          border: 1px dashed #27272a;
          background: #0c0c0f;
          margin-bottom: 6px;
        }
        .new-item-row { display: flex; gap: 10px; margin-bottom: 10px; }
        .new-item-row input { flex: 1; }
        .new-item-actions { display: flex; gap: 6px; justify-content: flex-end; margin-top: 10px; }

        .toast {
          position: fixed;
          bottom: 24px;
          left: 50%;
          transform: translateX(-50%) translateY(0);
          background: #fafafa;
          color: #09090b;
          font-size: 13px;
          font-weight: 500;
          padding: 10px 20px;
          border-radius: 10px;
          box-shadow: 0 8px 30px rgba(0,0,0,0.5);
          z-index: 100;
          animation: toastIn 0.3s ease;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        @keyframes toastIn {
          from { opacity: 0; transform: translateX(-50%) translateY(10px); }
          to { opacity: 1; transform: translateX(-50%) translateY(0); }
        }

        .empty-state {
          text-align: center;
          padding: 60px 24px;
          color: #3f3f46;
        }
        .empty-state h3 { font-size: 16px; color: #52525b; margin-bottom: 8px; font-weight: 500; }
        .empty-state p { font-size: 13px; margin-bottom: 20px; }

        .preview-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0,0,0,0.7);
          backdrop-filter: blur(4px);
          z-index: 50;
          display: flex;
          align-items: center;
          justify-content: center;
          animation: fadeIn 0.2s ease;
        }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        .preview-modal {
          background: #0f0f12;
          border: 1px solid #27272a;
          border-radius: 16px;
          width: 90%;
          max-width: 640px;
          max-height: 80vh;
          overflow-y: auto;
          padding: 32px;
          animation: slideUp 0.25s ease;
        }
        @keyframes slideUp { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        .preview-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 24px; }
        .preview-title { font-size: 16px; font-weight: 600; color: #fafafa; }
        .preview-ver { font-family: 'JetBrains Mono', monospace; font-size: 22px; font-weight: 500; color: #fafafa; margin-bottom: 4px; }
        .preview-date { font-size: 13px; color: #52525b; margin-bottom: 20px; }
        .preview-item { padding: 12px 16px; border-radius: 10px; border: 1px solid #1a1a1e; margin-bottom: 6px; }
        .preview-item-top { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
        .preview-item-title { font-size: 14px; font-weight: 500; color: #e4e4e7; }
        .preview-item-desc { font-size: 13px; color: #71717a; line-height: 1.5; }

        .type-badge {
          font-family: 'JetBrains Mono', monospace;
          font-size: 10px;
          font-weight: 500;
          letter-spacing: 0.04em;
          padding: 2px 8px;
          border-radius: 5px;
          white-space: nowrap;
        }

        .divider { height: 1px; background: #18181b; margin: 24px 0; }
      `}</style>

      {/* Sidebar */}
      <div className="sidebar">
        <div className="sidebar-header">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div className="sidebar-title">
              Releases <span>{entries.length}</span>
            </div>
            <button className="btn btn-sm btn-primary" onClick={addEntry}>
              <Icons.Plus /> New
            </button>
          </div>
        </div>
        <div className="sidebar-list">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className={`release-card ${selectedId === entry.id ? "active" : ""}`}
              onClick={() => { setSelectedId(entry.id); setEditingEntry(null); setShowNewItem(false); }}
            >
              <div className="release-card-top">
                <span className="release-version">
                  {entry.version ? `v${entry.version}` : "Untitled"}
                </span>
                <span className="release-date">{entry.date}</span>
              </div>
              <div className="release-meta">
                <span className={`status-dot ${entry.status}`} />
                <span className="release-status">{entry.status}</span>
                <span className="release-count">· {entry.items.length} changes</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main */}
      <div className="main">
        {selected ? (
          <>
            <div className="main-header">
              <div className="main-header-left">
                <h2>{selected.version ? `v${selected.version}` : "New Release"}</h2>
                <p>{selected.date} · {selected.items.length} changes · {selected.status}</p>
              </div>
              <div className="main-actions">
                <button className="btn btn-sm btn-ghost" onClick={() => setShowPreview(true)}>
                  <Icons.Eye /> Preview
                </button>
                <button className="btn btn-sm btn-ghost" onClick={() => duplicateEntry(selected.id)}>
                  <Icons.Copy /> Duplicate
                </button>
                <button className="btn btn-sm btn-ghost btn-danger" onClick={() => deleteEntry(selected.id)}>
                  <Icons.Trash /> Delete
                </button>
                <button
                  className={`btn btn-sm ${selected.status === "published" ? "btn" : "btn-success"}`}
                  onClick={() => toggleStatus(selected.id)}
                >
                  {selected.status === "published" ? (
                    <><Icons.X /> Unpublish</>
                  ) : (
                    <><Icons.Send /> Publish</>
                  )}
                </button>
              </div>
            </div>

            <div className="main-content">
              {/* Meta Fields */}
              {editingEntry ? (
                <div className="meta-grid">
                  <div className="field-group">
                    <label className="field-label">Version</label>
                    <input
                      className="field-value"
                      placeholder="e.g. 3.2.0"
                      value={editingEntry.version}
                      onChange={(e) => setEditingEntry({ ...editingEntry, version: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label className="field-label">Date</label>
                    <input
                      className="field-value"
                      type="date"
                      value={editingEntry.date}
                      onChange={(e) => setEditingEntry({ ...editingEntry, date: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label className="field-label">Tag</label>
                    <select
                      className="field-value"
                      value={editingEntry.tag}
                      onChange={(e) => setEditingEntry({ ...editingEntry, tag: e.target.value })}
                    >
                      <option value="">None</option>
                      <option value="Latest">Latest</option>
                      <option value="Major">Major</option>
                      <option value="Beta">Beta</option>
                      <option value="Hotfix">Hotfix</option>
                    </select>
                  </div>
                  <div style={{ gridColumn: "1 / -1", display: "flex", gap: 6, justifyContent: "flex-end" }}>
                    <button className="btn btn-sm" onClick={() => setEditingEntry(null)}>Cancel</button>
                    <button className="btn btn-sm btn-primary" onClick={updateEntryMeta}>
                      <Icons.Check /> Save
                    </button>
                  </div>
                </div>
              ) : (
                <div className="meta-grid">
                  <div className="field-group">
                    <span className="field-label">Version</span>
                    <span className="field-static" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
                      {selected.version || "—"}
                    </span>
                  </div>
                  <div className="field-group">
                    <span className="field-label">Date</span>
                    <span className="field-static">{selected.date}</span>
                  </div>
                  <div className="field-group">
                    <span className="field-label">Tag</span>
                    <span className="field-static">{selected.tag || "None"}</span>
                  </div>
                  <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "flex-end" }}>
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={() => setEditingEntry({ version: selected.version, date: selected.date, tag: selected.tag })}
                    >
                      <Icons.Edit /> Edit details
                    </button>
                  </div>
                </div>
              )}

              <div className="divider" />

              {/* Changes */}
              <div className="section-header">
                <span className="section-title">Changes ({selected.items.length})</span>
                <button className="btn btn-sm" onClick={() => setShowNewItem(true)}>
                  <Icons.Plus /> Add change
                </button>
              </div>

              {showNewItem && (
                <div className="new-item-form">
                  <div className="new-item-row">
                    <select
                      className="field-value"
                      style={{ width: 130, flexShrink: 0 }}
                      value={newItem.type}
                      onChange={(e) => setNewItem({ ...newItem, type: e.target.value })}
                    >
                      <option value="new">New</option>
                      <option value="improved">Improved</option>
                      <option value="fixed">Fixed</option>
                      <option value="deprecated">Deprecated</option>
                    </select>
                    <input
                      className="field-value"
                      placeholder="Title"
                      value={newItem.title}
                      onChange={(e) => setNewItem({ ...newItem, title: e.target.value })}
                      onKeyDown={(e) => e.key === "Enter" && addItem()}
                    />
                  </div>
                  <textarea
                    className="field-value"
                    style={{ width: "100%", minHeight: 60, resize: "vertical" }}
                    placeholder="Description (optional)"
                    value={newItem.description}
                    onChange={(e) => setNewItem({ ...newItem, description: e.target.value })}
                  />
                  <div className="new-item-actions">
                    <button className="btn btn-sm" onClick={() => { setShowNewItem(false); setNewItem({ type: "new", title: "", description: "" }); }}>Cancel</button>
                    <button className="btn btn-sm btn-primary" onClick={addItem}>
                      <Icons.Check /> Add
                    </button>
                  </div>
                </div>
              )}

              {selected.items.length === 0 && !showNewItem ? (
                <div className="empty-state">
                  <h3>No changes yet</h3>
                  <p>Add your first change to this release.</p>
                  <button className="btn btn-sm" onClick={() => setShowNewItem(true)}>
                    <Icons.Plus /> Add change
                  </button>
                </div>
              ) : (
                selected.items.map((item) => {
                  const cfg = typeConfig[item.type];
                  return (
                    <div key={item.id} className="item-row">
                      <div className="item-grip"><Icons.Grip /></div>
                      <div className="item-body">
                        <div className="item-top">
                          <span
                            className="type-badge"
                            style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}` }}
                          >
                            {cfg.label}
                          </span>
                          <span className="item-title">{item.title}</span>
                        </div>
                        {item.description && <div className="item-desc">{item.description}</div>}
                      </div>
                      <div className="item-actions">
                        <button className="btn btn-sm btn-ghost btn-danger" onClick={() => deleteItem(item.id)}>
                          <Icons.Trash />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : (
          <div className="empty-state" style={{ paddingTop: 120 }}>
            <h3>No releases</h3>
            <p>Create your first release to get started.</p>
            <button className="btn btn-primary" onClick={addEntry}>
              <Icons.Plus /> New Release
            </button>
          </div>
        )}
      </div>

      {/* Preview Modal */}
      {showPreview && selected && (
        <div className="preview-overlay" onClick={() => setShowPreview(false)}>
          <div className="preview-modal" onClick={(e) => e.stopPropagation()}>
            <div className="preview-header">
              <span className="preview-title">Preview</span>
              <button className="btn btn-sm btn-ghost" onClick={() => setShowPreview(false)}>
                <Icons.X /> Close
              </button>
            </div>
            <div className="preview-ver">v{selected.version || "0.0.0"}</div>
            <div className="preview-date">{selected.date}</div>
            {selected.items.map((item) => {
              const cfg = typeConfig[item.type];
              return (
                <div key={item.id} className="preview-item">
                  <div className="preview-item-top">
                    <span className="type-badge" style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}` }}>
                      {cfg.label}
                    </span>
                    <span className="preview-item-title">{item.title}</span>
                  </div>
                  {item.description && <div className="preview-item-desc">{item.description}</div>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="toast">
          <Icons.Check /> {toast}
        </div>
      )}
    </div>
  );
}

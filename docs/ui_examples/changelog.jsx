import { useState } from "react";

const entries = [
  {
    version: "3.2.0",
    date: "February 28, 2026",
    tag: "Latest",
    items: [
      { type: "new", title: "AI-Powered Search", description: "Semantic search across your entire workspace with natural language queries. Results are ranked by relevance and context." },
      { type: "new", title: "Collaborative Canvases", description: "Real-time infinite canvases with multiplayer cursors, sticky notes, and embedded media support." },
      { type: "improved", title: "Dashboard Performance", description: "Reduced initial load time by 62% through lazy hydration and optimized data fetching strategies." },
      { type: "fixed", title: "Export Formatting", description: "Resolved an issue where PDF exports would occasionally drop custom fonts on certain page breaks." },
    ],
  },
  {
    version: "3.1.4",
    date: "February 14, 2026",
    items: [
      { type: "improved", title: "Keyboard Navigation", description: "Full keyboard accessibility across all modal dialogs and dropdown menus. Tab order now follows visual hierarchy." },
      { type: "improved", title: "Dark Mode Contrast", description: "Adjusted surface colors and border opacity for better readability in dark mode across all components." },
      { type: "fixed", title: "Notification Badges", description: "Fixed badge count not updating in real-time when messages are read from a different device." },
      { type: "fixed", title: "Date Picker Locale", description: "Corrected date formatting for non-English locales in the calendar date picker component." },
    ],
  },
  {
    version: "3.1.0",
    date: "January 30, 2026",
    items: [
      { type: "new", title: "Workflow Automations", description: "Build custom automation rules with a visual node editor. Trigger actions based on events, schedules, or conditions." },
      { type: "new", title: "API Webhooks v2", description: "Redesigned webhook system with retry logic, payload signing, and a dedicated event log for debugging." },
      { type: "improved", title: "File Upload Limits", description: "Increased maximum file size from 25MB to 100MB for all plan tiers. Chunked uploads now resume after interruption." },
      { type: "deprecated", title: "Legacy REST Endpoints", description: "The v1 API endpoints are now deprecated and will be removed on June 1, 2026. Please migrate to the v2 API." },
    ],
  },
  {
    version: "3.0.2",
    date: "January 12, 2026",
    items: [
      { type: "fixed", title: "Authentication Token Refresh", description: "Resolved edge case where expired refresh tokens caused silent logouts during long editing sessions." },
      { type: "fixed", title: "Mobile Layout Shift", description: "Eliminated unexpected content layout shifts on mobile devices when the virtual keyboard appears." },
      { type: "improved", title: "Search Indexing Speed", description: "Content is now indexed within seconds of creation, down from the previous 2-minute average delay." },
    ],
  },
  {
    version: "3.0.0",
    date: "December 20, 2025",
    tag: "Major",
    items: [
      { type: "new", title: "Redesigned Interface", description: "A completely reimagined UI built from the ground up with improved information density, spatial navigation, and theming." },
      { type: "new", title: "Plugin Marketplace", description: "Discover, install, and manage third-party plugins directly from the app. Includes a developer SDK for building custom plugins." },
      { type: "new", title: "Advanced Permissions", description: "Granular role-based access control with custom permission sets, audit logs, and conditional access policies." },
      { type: "improved", title: "Onboarding Flow", description: "New interactive walkthrough that adapts to your role, guiding you through the features most relevant to your workflow." },
      { type: "deprecated", title: "Classic Theme", description: "The legacy classic theme has been retired. All customization options are now available in the new theming engine." },
    ],
  },
];

const typeConfig = {
  new: { label: "New", color: "#10b981", bg: "rgba(16,185,129,0.08)", border: "rgba(16,185,129,0.2)" },
  improved: { label: "Improved", color: "#6366f1", bg: "rgba(99,102,241,0.08)", border: "rgba(99,102,241,0.2)" },
  fixed: { label: "Fixed", color: "#f59e0b", bg: "rgba(245,158,11,0.08)", border: "rgba(245,158,11,0.2)" },
  deprecated: { label: "Deprecated", color: "#ef4444", bg: "rgba(239,68,68,0.08)", border: "rgba(239,68,68,0.2)" },
};

const filterOptions = ["All", "New", "Improved", "Fixed", "Deprecated"];

export default function Changelog() {
  const [activeFilter, setActiveFilter] = useState("All");

  const filteredEntries = entries
    .map((entry) => ({
      ...entry,
      items: entry.items.filter(
        (item) => activeFilter === "All" || typeConfig[item.type].label === activeFilter
      ),
    }))
    .filter((entry) => entry.items.length > 0);

  return (
    <div style={{
      minHeight: "100vh",
      background: "#09090b",
      color: "#fafafa",
      fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif",
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;1,9..40,300&family=JetBrains+Mono:wght@400;500&display=swap');

        * { box-sizing: border-box; margin: 0; padding: 0; }

        .changelog-wrapper {
          max-width: 720px;
          margin: 0 auto;
          padding: 80px 24px 120px;
        }

        .header-eyebrow {
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px;
          font-weight: 500;
          letter-spacing: 0.12em;
          text-transform: uppercase;
          color: #6366f1;
          margin-bottom: 16px;
        }

        .header-title {
          font-size: 42px;
          font-weight: 600;
          letter-spacing: -0.03em;
          line-height: 1.1;
          color: #fafafa;
          margin-bottom: 14px;
        }

        .header-subtitle {
          font-size: 16px;
          line-height: 1.6;
          color: #71717a;
          font-weight: 300;
          max-width: 500px;
        }

        .filters {
          display: flex;
          gap: 6px;
          margin-top: 40px;
          margin-bottom: 56px;
          flex-wrap: wrap;
        }

        .filter-btn {
          font-family: 'DM Sans', sans-serif;
          font-size: 13px;
          font-weight: 500;
          padding: 7px 16px;
          border-radius: 100px;
          border: 1px solid #27272a;
          background: transparent;
          color: #a1a1aa;
          cursor: pointer;
          transition: all 0.2s ease;
        }
        .filter-btn:hover {
          border-color: #3f3f46;
          color: #e4e4e7;
        }
        .filter-btn.active {
          background: #fafafa;
          color: #09090b;
          border-color: #fafafa;
        }

        .version-block {
          position: relative;
          padding-left: 32px;
          margin-bottom: 56px;
        }

        .version-block::before {
          content: '';
          position: absolute;
          left: 5px;
          top: 10px;
          bottom: -56px;
          width: 1px;
          background: linear-gradient(to bottom, #27272a 0%, #27272a 80%, transparent 100%);
        }

        .version-block:last-child::before {
          bottom: 0;
        }

        .version-dot {
          position: absolute;
          left: 0;
          top: 6px;
          width: 11px;
          height: 11px;
          border-radius: 50%;
          border: 2px solid #3f3f46;
          background: #09090b;
          transition: border-color 0.2s;
        }

        .version-block:first-child .version-dot {
          border-color: #6366f1;
          box-shadow: 0 0 0 3px rgba(99,102,241,0.15);
        }

        .version-header {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 20px;
          flex-wrap: wrap;
        }

        .version-number {
          font-family: 'JetBrains Mono', monospace;
          font-size: 18px;
          font-weight: 500;
          color: #fafafa;
          letter-spacing: -0.01em;
        }

        .version-date {
          font-size: 13px;
          color: #52525b;
          font-weight: 400;
        }

        .version-tag {
          font-family: 'JetBrains Mono', monospace;
          font-size: 10px;
          font-weight: 500;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          padding: 3px 10px;
          border-radius: 100px;
          background: rgba(99,102,241,0.12);
          color: #818cf8;
        }
        .version-tag.major {
          background: rgba(245,158,11,0.12);
          color: #fbbf24;
        }

        .change-item {
          padding: 16px 20px;
          border-radius: 12px;
          border: 1px solid #1a1a1e;
          background: #0f0f12;
          margin-bottom: 8px;
          transition: all 0.2s ease;
        }
        .change-item:hover {
          border-color: #27272a;
          background: #131316;
          transform: translateX(2px);
        }

        .change-item-top {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 6px;
        }

        .type-badge {
          font-family: 'JetBrains Mono', monospace;
          font-size: 10.5px;
          font-weight: 500;
          letter-spacing: 0.04em;
          padding: 3px 10px;
          border-radius: 6px;
          white-space: nowrap;
        }

        .change-title {
          font-size: 14.5px;
          font-weight: 500;
          color: #e4e4e7;
        }

        .change-desc {
          font-size: 13.5px;
          line-height: 1.6;
          color: #71717a;
          font-weight: 300;
        }

        .fade-in {
          animation: fadeUp 0.4s ease both;
        }
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .subscribe-bar {
          margin-top: 16px;
          padding: 20px 24px;
          border-radius: 14px;
          border: 1px solid #1a1a1e;
          background: linear-gradient(135deg, #0f0f12 0%, #13131a 100%);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          flex-wrap: wrap;
        }
        .subscribe-text {
          font-size: 14px;
          color: #a1a1aa;
          font-weight: 400;
        }
        .subscribe-text strong {
          color: #e4e4e7;
          font-weight: 500;
        }
        .subscribe-btn {
          font-family: 'DM Sans', sans-serif;
          font-size: 13px;
          font-weight: 500;
          padding: 9px 20px;
          border-radius: 8px;
          border: none;
          background: #fafafa;
          color: #09090b;
          cursor: pointer;
          transition: all 0.15s ease;
          white-space: nowrap;
        }
        .subscribe-btn:hover {
          background: #e4e4e7;
          transform: translateY(-1px);
        }
      `}</style>

      <div className="changelog-wrapper">
        {/* Header */}
        <div className="fade-in">
          <div className="header-eyebrow">Changelog</div>
          <h1 className="header-title">What's new</h1>
          <p className="header-subtitle">
            All the latest updates, improvements, and fixes. We ship fast and document everything.
          </p>
        </div>

        {/* Filters */}
        <div className="filters fade-in" style={{ animationDelay: "0.08s" }}>
          {filterOptions.map((f) => (
            <button
              key={f}
              className={`filter-btn ${activeFilter === f ? "active" : ""}`}
              onClick={() => setActiveFilter(f)}
            >
              {f}
            </button>
          ))}
        </div>

        {/* Timeline */}
        <div>
          {filteredEntries.map((entry, ei) => (
            <div
              key={entry.version}
              className="version-block fade-in"
              style={{ animationDelay: `${0.12 + ei * 0.06}s` }}
            >
              <div className="version-dot" />

              <div className="version-header">
                <span className="version-number">v{entry.version}</span>
                {entry.tag && (
                  <span className={`version-tag ${entry.tag === "Major" ? "major" : ""}`}>
                    {entry.tag}
                  </span>
                )}
                <span className="version-date">{entry.date}</span>
              </div>

              {entry.items.map((item, ii) => {
                const cfg = typeConfig[item.type];
                return (
                  <div key={ii} className="change-item">
                    <div className="change-item-top">
                      <span
                        className="type-badge"
                        style={{
                          background: cfg.bg,
                          color: cfg.color,
                          border: `1px solid ${cfg.border}`,
                        }}
                      >
                        {cfg.label}
                      </span>
                      <span className="change-title">{item.title}</span>
                    </div>
                    <div className="change-desc">{item.description}</div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* Subscribe CTA */}
        <div className="subscribe-bar fade-in" style={{ animationDelay: "0.5s" }}>
          <div className="subscribe-text">
            <strong>Stay in the loop.</strong> Get notified when we ship something new.
          </div>
          <button className="subscribe-btn">Subscribe to updates</button>
        </div>
      </div>
    </div>
  );
}

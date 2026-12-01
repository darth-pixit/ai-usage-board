import React, { useEffect, useMemo, useState } from "react";
import type { BoardSnapshot, LimitWindow, ProviderRow } from "@ai-usage-board/core";
import { ProviderLogo } from "./ProviderLogo";

function formatCountdown(resetsAt?: string | null): string {
  if (!resetsAt) return "—";
  const target = new Date(resetsAt);
  if (Number.isNaN(target.getTime())) return resetsAt;
  const diffMs = target.getTime() - Date.now();
  if (diffMs <= 0) return "Resetting";
  const mins = Math.floor(diffMs / 60000);
  const days = Math.floor(mins / (60 * 24));
  const hours = Math.floor((mins % (60 * 24)) / 60);
  const m = mins % 60;
  if (days > 0) return `in ${days}d ${hours}h`;
  if (hours > 0) return `in ${hours}h ${m}m`;
  return `in ${m}m`;
}

function formatAmount(w: LimitWindow, kind: "used" | "available"): string {
  if (kind === "used") {
    if (w.used != null && w.limit != null) {
      if (w.unit === "USD") return `$${w.used.toFixed(2)} / $${w.limit.toFixed(0)}`;
      return `${w.used.toLocaleString()} / ${w.limit.toLocaleString()} ${w.unit}`;
    }
    return `${w.usedPercent}%`;
  }
  if (w.available != null) {
    if (w.unit === "USD") return `$${w.available.toFixed(2)} left`;
    return `${w.available.toLocaleString()} ${w.unit}`;
  }
  return `${w.availablePercent}%`;
}

function barClass(usedPercent: number): string {
  if (usedPercent >= 90) return "fill-crit";
  if (usedPercent >= 75) return "fill-warn";
  return "fill-ok";
}

function tightestWindow(row: ProviderRow): LimitWindow | null {
  const active = row.windows.filter((w) => !w.idle);
  if (active.length === 0) return null;
  return active.reduce((a, b) => (b.usedPercent > a.usedPercent ? b : a));
}

export const App: React.FC = () => {
  const [snapshot, setSnapshot] = useState<BoardSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    claude: true,
    antigravity: true,
  });
  const [theme, setTheme] = useState<"dark" | "light">(
    () => (localStorage.getItem("aub.theme") as "dark" | "light") || "dark"
  );
  const [token, setToken] = useState(() => localStorage.getItem("aub.token") || "");
  const [showTokenModal, setShowTokenModal] = useState(false);
  const [editRow, setEditRow] = useState<ProviderRow | null>(null);
  const [editUsed, setEditUsed] = useState("");
  const [editLimit, setEditLimit] = useState("");
  const [editPlan, setEditPlan] = useState("");
  const [, setTick] = useState(0);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("aub.theme", theme);
  }, [theme]);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  const authHeaders = useMemo((): Record<string, string> => {
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, [token]);

  async function loadSnapshot(forceRefresh = false) {
    try {
      setError(null);
      const res = await fetch(forceRefresh ? "/api/refresh" : "/api/snapshot", {
        method: forceRefresh ? "POST" : "GET",
        headers: authHeaders,
      });
      if (res.status === 401) {
        setShowTokenModal(true);
        setError("Bearer token required");
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as BoardSnapshot;
      setSnapshot(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  useEffect(() => {
    void loadSnapshot();
    if (token) return;
    const es = new EventSource("/api/events");
    es.addEventListener("snapshot", (ev) => {
      try {
        setSnapshot(JSON.parse((ev as MessageEvent).data) as BoardSnapshot);
      } catch {
        // ignore parse error
      }
    });
    return () => es.close();
  }, [token]);

  const filteredProviders = useMemo(() => {
    if (!snapshot) return [];
    const q = filter.trim().toLowerCase();
    if (!q) return snapshot.providers;
    return snapshot.providers.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.plan ?? "").toLowerCase().includes(q) ||
        p.windows.some((w) => w.label.toLowerCase().includes(q) || (w.model ?? "").toLowerCase().includes(q))
    );
  }, [snapshot, filter]);

  function toggleExpand(id: string) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function openEdit(row: ProviderRow, e: React.MouseEvent) {
    e.stopPropagation();
    const w = row.windows[0];
    setEditRow(row);
    setEditUsed(String(w?.used ?? 0));
    setEditLimit(String(w?.limit ?? 1000));
    setEditPlan(row.plan ?? "");
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editRow) return;
    const body =
      editRow.id === "magicpatterns"
        ? { usedCredits: Number(editUsed), monthlyLimit: Number(editLimit), plan: editPlan }
        : { windowId: editRow.windows[0]?.id, used: Number(editUsed), limit: Number(editLimit) };
    const res = await fetch(`/api/providers/${encodeURIComponent(editRow.id)}/manual`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      setSnapshot((await res.json()) as BoardSnapshot);
      setEditRow(null);
    }
  }

  return (
    <div className="container">
      <header className="topbar">
        <div className="brand">
          <h1>AI Usage Board</h1>
          {snapshot && (
            <span className={`pill ${snapshot.demoMode ? "demo" : "live"}`}>
              {snapshot.demoMode ? "DEMO DATA" : "LIVE"}
            </span>
          )}
        </div>

        <div className="controls">
          <input
            className="input"
            placeholder="Filter tool, model, or plan..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <button className="btn" onClick={() => void loadSnapshot(true)}>
            Refresh
          </button>
          <button
            className="btn"
            onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
          >
            {theme === "dark" ? "Light" : "Dark"}
          </button>
          <button className="btn" onClick={() => setShowTokenModal(true)}>
            Token
          </button>
        </div>
      </header>

      {error && (
        <div className="pill" style={{ marginBottom: 12, color: "var(--crit)" }}>
          {error}
        </div>
      )}

      <div className="board-card">
        <table className="board">
          <thead>
            <tr>
              <th>Tool &amp; Plan</th>
              <th>Limit / Model</th>
              <th>Usage</th>
              <th>Available</th>
              <th className="hide-mobile">Meter</th>
              <th>Next Reset</th>
            </tr>
          </thead>
          <tbody>
            {filteredProviders.map((row) => {
              const primary = tightestWindow(row);
              const hasDetails =
                row.windows.length > 1 || (row.accounts && row.accounts.length > 1);
              const isOpen = Boolean(expanded[row.id]);

              return (
                <React.Fragment key={row.id}>
                  <tr
                    className="provider-row"
                    onClick={() => hasDetails && toggleExpand(row.id)}
                  >
                    <td>
                      <div className="provider-cell">
                        <span className="chevron">
                          {hasDetails ? (isOpen ? "▾" : "▸") : ""}
                        </span>
                        <ProviderLogo icon={row.icon} name={row.name} />
                        <div className="provider-meta">
                          <div className="provider-title">
                            <span>{row.name}</span>
                            {row.plan && <span className="plan-badge">{row.plan}</span>}
                            {row.editable && (
                              <button
                                className="edit-btn"
                                onClick={(e) => openEdit(row, e)}
                              >
                                Edit
                              </button>
                            )}
                          </div>
                          <span className="account-sub">
                            {row.accountLabel || row.source}
                            {row.accounts && row.accounts.length > 1
                              ? ` · ${row.accounts.length} accounts`
                              : ""}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td>{primary ? primary.label : row.error ? "Error" : "—"}</td>
                    <td className="mono">{primary ? formatAmount(primary, "used") : "—"}</td>
                    <td className="mono">
                      {primary ? formatAmount(primary, "available") : row.error ?? "—"}
                    </td>
                    <td className="hide-mobile">
                      {primary ? (
                        <div className="meter-wrap">
                          <div className="meter-track">
                            <div
                              className={`meter-fill ${barClass(primary.usedPercent)}`}
                              style={{ width: `${primary.usedPercent}%` }}
                            />
                          </div>
                          <span className="mono muted" style={{ fontSize: "0.75rem", width: 36 }}>
                            {primary.usedPercent}%
                          </span>
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="muted">
                      {primary
                        ? primary.resetDescription || formatCountdown(primary.resetsAt)
                        : "—"}
                    </td>
                  </tr>

                  {isOpen &&
                    row.windows.map((w) => (
                      <tr key={`${row.id}-${w.id}`} className="sub-row">
                        <td style={{ paddingLeft: 56 }} className="muted">
                          {w.model ? `Model: ${w.model}` : "Window"}
                        </td>
                        <td>{w.label}</td>
                        <td className="mono">{formatAmount(w, "used")}</td>
                        <td className="mono">{formatAmount(w, "available")}</td>
                        <td className="hide-mobile">
                          <div className="meter-wrap">
                            <div className="meter-track">
                              <div
                                className={`meter-fill ${barClass(w.usedPercent)}`}
                                style={{ width: `${w.usedPercent}%` }}
                              />
                            </div>
                            <span className="mono muted" style={{ fontSize: "0.75rem", width: 36 }}>
                              {w.usedPercent}%
                            </span>
                          </div>
                        </td>
                        <td className="muted">
                          {w.resetDescription || formatCountdown(w.resetsAt)}
                        </td>
                      </tr>
                    ))}

                  {isOpen &&
                    row.accounts &&
                    row.accounts.length > 1 &&
                    row.accounts.map((acc) => {
                      const accPrimary = acc.windows[0];
                      return (
                        <tr key={`${row.id}-acc-${acc.id}`} className="sub-row">
                          <td style={{ paddingLeft: 56 }}>
                            <strong>{acc.label}</strong>{" "}
                            <span className="plan-badge">{acc.plan || "Account"}</span>
                            {acc.email && <span className="muted"> · {acc.email}</span>}
                          </td>
                          <td>{accPrimary ? accPrimary.label : "—"}</td>
                          <td className="mono">
                            {accPrimary ? formatAmount(accPrimary, "used") : "—"}
                          </td>
                          <td className="mono">
                            {accPrimary ? formatAmount(accPrimary, "available") : acc.error ?? "—"}
                          </td>
                          <td className="hide-mobile">
                            {accPrimary ? (
                              <div className="meter-wrap">
                                <div className="meter-track">
                                  <div
                                    className={`meter-fill ${barClass(accPrimary.usedPercent)}`}
                                    style={{ width: `${accPrimary.usedPercent}%` }}
                                  />
                                </div>
                                <span
                                  className="mono muted"
                                  style={{ fontSize: "0.75rem", width: 36 }}
                                >
                                  {accPrimary.usedPercent}%
                                </span>
                              </div>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="muted">
                            {accPrimary ? formatCountdown(accPrimary.resetsAt) : "—"}
                          </td>
                        </tr>
                      );
                    })}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <footer className="footer-note">
        <span>
          Updated:{" "}
          {snapshot ? new Date(snapshot.generatedAt).toLocaleTimeString() : "Loading..."}
        </span>
        <span>MCP endpoint: /mcp · SSE: /api/events</span>
      </footer>

      {showTokenModal && (
        <div className="modal-backdrop" onClick={() => setShowTokenModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Hub Auth Token</h3>
            <p className="muted" style={{ margin: 0, fontSize: "0.82rem" }}>
              Optional bearer token when connecting from iOS/Android over Tailscale or LAN.
            </p>
            <input
              className="input"
              type="password"
              placeholder="Paste AI_USAGE_BOARD_TOKEN..."
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button className="btn" onClick={() => setShowTokenModal(false)}>
                Close
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  localStorage.setItem("aub.token", token);
                  setShowTokenModal(false);
                  void loadSnapshot(true);
                }}
              >
                Save &amp; Connect
              </button>
            </div>
          </div>
        </div>
      )}

      {editRow && (
        <div className="modal-backdrop" onClick={() => setEditRow(null)}>
          <form className="modal" onSubmit={saveEdit} onClick={(e) => e.stopPropagation()}>
            <h3>Update {editRow.name}</h3>
            <label className="field">
              Plan
              <input
                className="input"
                value={editPlan}
                onChange={(e) => setEditPlan(e.target.value)}
              />
            </label>
            <label className="field">
              Used
              <input
                className="input"
                type="number"
                value={editUsed}
                onChange={(e) => setEditUsed(e.target.value)}
              />
            </label>
            <label className="field">
              Monthly Limit
              <input
                className="input"
                type="number"
                value={editLimit}
                onChange={(e) => setEditLimit(e.target.value)}
              />
            </label>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button type="button" className="btn" onClick={() => setEditRow(null)}>
                Cancel
              </button>
              <button type="submit" className="btn primary">
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

import { useState, useMemo } from "react";

const PHASES = ["All", "powerplay", "middle", "death"];
const SEASONS = ["All", "2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"];

function sign(v) {
  return v >= 0 ? `+${v.toFixed(2)}` : v.toFixed(2);
}

function Badge({ role }) {
  const colors = { batter: { bg: "#1d3a5e", text: "#60a5fa" }, bowler: { bg: "#1a3a2a", text: "#4ade80" } };
  const c = colors[role] || colors.batter;
  return (
    <span style={{ ...styles.badge, background: c.bg, color: c.text }}>
      {role}
    </span>
  );
}

export default function Leaderboard({ players, onSelectPlayer }) {
  const [role, setRole] = useState("All");
  const [phase, setPhase] = useState("All");
  const [season, setSeason] = useState("All");
  const [sortBy, setSortBy] = useState("rae_per100_shrunk");
  const [sortDir, setSortDir] = useState(-1); // -1 = desc

  const filtered = useMemo(() => {
    return players
      .filter((p) => {
        if (role !== "All" && p.role !== role) return false;
        return true;
      })
      .map((p) => {
        let metric;
        if (phase !== "All") {
          const ph = p.by_phase?.[phase];
          metric = ph ?? null;
        } else if (season !== "All") {
          const s = p.by_season?.[season];
          metric = s ?? null;
        } else {
          metric = p.rae_per100_shrunk;
        }
        return { ...p, display_metric: metric };
      })
      .filter((p) => p.display_metric !== null)
      .sort((a, b) => {
        const av = a[sortBy] ?? a.display_metric ?? 0;
        const bv = b[sortBy] ?? b.display_metric ?? 0;
        return sortDir * (bv - av);
      });
  }, [players, role, phase, season, sortBy, sortDir]);

  function toggleSort(col) {
    if (sortBy === col) setSortDir((d) => -d);
    else { setSortBy(col); setSortDir(-1); }
  }

  function sortIcon(col) {
    if (sortBy !== col) return " ↕";
    return sortDir === -1 ? " ↓" : " ↑";
  }

  function metricLabel() {
    if (phase !== "All") return `RAE/100 (${phase})`;
    if (season !== "All") return `RAE/100 (${season})`;
    return "RAE/100 (shrunk)";
  }

  return (
    <div>
      <div style={styles.filterRow}>
        <FilterSelect label="Role" value={role} onChange={setRole} options={["All", "batter", "bowler"]} />
        <FilterSelect label="Phase" value={phase} onChange={setPhase} options={PHASES} />
        <FilterSelect label="Season" value={season} onChange={setSeason} options={SEASONS} />
      </div>

      <div style={styles.meta}>
        Showing {filtered.length} players &mdash; click a name for the player card
      </div>

      <div style={styles.tableWrap}>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>#</th>
              <th style={styles.th}>Name</th>
              <th style={styles.th}>Role</th>
              <th style={{ ...styles.th, cursor: "pointer" }} onClick={() => toggleSort("balls")}>
                Balls{sortIcon("balls")}
              </th>
              <th style={{ ...styles.th, cursor: "pointer" }} onClick={() => toggleSort("rae_total")}>
                RAE Total{sortIcon("rae_total")}
              </th>
              <th style={{ ...styles.th, cursor: "pointer" }} onClick={() => toggleSort("rae_per100")}>
                RAE/100{sortIcon("rae_per100")}
              </th>
              <th style={{ ...styles.th, cursor: "pointer" }} onClick={() => toggleSort("rae_per100_shrunk")}>
                {metricLabel()}{sortIcon("rae_per100_shrunk")}
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p, i) => {
              const metric = p.display_metric ?? p.rae_per100_shrunk;
              const color = metric > 0 ? "#4ade80" : metric < 0 ? "#f87171" : "#94a3b8";
              return (
                <tr key={p.name + p.role} style={styles.row} onMouseEnter={(e) => (e.currentTarget.style.background = "#1a1f2e")} onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}>
                  <td style={styles.td}>{i + 1}</td>
                  <td style={styles.td}>
                    <button onClick={() => onSelectPlayer(p)} style={styles.nameBtn}>
                      {p.name}
                    </button>
                  </td>
                  <td style={styles.td}><Badge role={p.role} /></td>
                  <td style={styles.td}>{p.balls.toLocaleString()}</td>
                  <td style={{ ...styles.td, color: p.rae_total > 0 ? "#4ade80" : "#f87171" }}>
                    {sign(p.rae_total)}
                  </td>
                  <td style={{ ...styles.td, color: p.rae_per100 > 0 ? "#4ade80" : "#f87171" }}>
                    {sign(p.rae_per100)}
                  </td>
                  <td style={{ ...styles.td, color, fontWeight: 600 }}>
                    {sign(metric)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FilterSelect({ label, value, onChange, options }) {
  return (
    <label style={styles.filterLabel}>
      <span style={styles.filterLabelText}>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} style={styles.select}>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );
}

const styles = {
  filterRow: { display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 20 },
  filterLabel: { display: "flex", flexDirection: "column", gap: 4 },
  filterLabelText: { fontSize: 12, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em" },
  select: { padding: "6px 12px", background: "#1a1f2e", border: "1px solid #2d3748", color: "#e2e8f0", borderRadius: 6, fontSize: 14, cursor: "pointer" },
  meta: { fontSize: 13, color: "#64748b", marginBottom: 16 },
  tableWrap: { overflowX: "auto" },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 14 },
  th: { padding: "10px 14px", textAlign: "left", color: "#94a3b8", fontWeight: 600, borderBottom: "1px solid #1e2536", background: "#1a1f2e", fontSize: 12, textTransform: "uppercase", letterSpacing: "0.05em", whiteSpace: "nowrap" },
  td: { padding: "10px 14px", borderBottom: "1px solid #1e2536", color: "#e2e8f0" },
  row: { transition: "background 0.1s" },
  nameBtn: { background: "none", border: "none", color: "#60a5fa", cursor: "pointer", fontSize: 14, padding: 0, textDecoration: "underline" },
  badge: { padding: "2px 8px", borderRadius: 4, fontSize: 12, fontWeight: 600 },
};

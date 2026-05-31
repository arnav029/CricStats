import { useState, useMemo } from "react";

const PHASE_NAMES = ["powerplay", "middle", "death"];
const PHASE_COLORS = { powerplay: "#60a5fa", middle: "#a78bfa", death: "#fb923c" };

function sign(v) {
  if (v === null || v === undefined) return "N/A";
  return v >= 0 ? `+${v.toFixed(2)}` : v.toFixed(2);
}

function metricColor(v) {
  if (v === null || v === undefined) return "#94a3b8";
  return v > 0 ? "#4ade80" : v < 0 ? "#f87171" : "#94a3b8";
}

function PhaseBar({ phase, value, maxAbs }) {
  if (value === null || value === undefined) return null;
  const width = maxAbs > 0 ? Math.abs(value) / maxAbs * 100 : 0;
  const color = PHASE_COLORS[phase];
  return (
    <div style={styles.phaseRow}>
      <span style={styles.phaseLabel}>{phase}</span>
      <div style={styles.barTrack}>
        <div style={{ ...styles.barFill, width: `${width}%`, background: color, opacity: value < 0 ? 0.5 : 1 }} />
      </div>
      <span style={{ ...styles.phaseValue, color: metricColor(value) }}>{sign(value)}</span>
    </div>
  );
}

function SeasonLine({ byseason }) {
  const entries = Object.entries(byseason || {}).sort((a, b) => a[0] - b[0]);
  if (entries.length < 2) return <div style={styles.noData}>Not enough seasons</div>;

  const values = entries.map(([, v]) => v);
  const minV = Math.min(...values, 0);
  const maxV = Math.max(...values, 0);
  const range = maxV - minV || 1;

  const W = 500, H = 140, PAD = 36;
  const xs = entries.map((_, i) => PAD + (i / (entries.length - 1)) * (W - PAD * 2));
  const ys = values.map((v) => H - PAD - ((v - minV) / range) * (H - PAD * 2));
  const zeroY = H - PAD - ((0 - minV) / range) * (H - PAD * 2);

  const pathD = xs.map((x, i) => `${i === 0 ? "M" : "L"}${x},${ys[i]}`).join(" ");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", overflow: "visible" }}>
      <line x1={PAD} y1={zeroY} x2={W - PAD} y2={zeroY} stroke="#2d3748" strokeWidth={1} strokeDasharray="4 3" />
      <path d={pathD} fill="none" stroke="#60a5fa" strokeWidth={2} />
      {entries.map(([season, v], i) => (
        <g key={season}>
          <circle cx={xs[i]} cy={ys[i]} r={4} fill={metricColor(v)} />
          <text x={xs[i]} y={H - 4} textAnchor="middle" fontSize={10} fill="#64748b">{season.slice(2)}</text>
          <text x={xs[i]} y={ys[i] - 8} textAnchor="middle" fontSize={9} fill={metricColor(v)}>{sign(v)}</text>
        </g>
      ))}
    </svg>
  );
}

export default function PlayerCard({ player, players, onSelectPlayer }) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    if (!search.trim()) return [];
    const q = search.toLowerCase();
    return players.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 8);
  }, [search, players]);

  if (!player) {
    return (
      <div>
        <p style={styles.hint}>Select a player from the Leaderboard, or search below:</p>
        <input
          style={styles.search}
          placeholder="Search player name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {filtered.map((p) => (
          <button key={p.name + p.role} onClick={() => onSelectPlayer(p)} style={styles.searchResult}>
            {p.name} <span style={styles.searchRole}>({p.role})</span>
          </button>
        ))}
      </div>
    );
  }

  const isBatter = player.role === "batter";
  const phases = PHASE_NAMES.map((ph) => ({ ph, v: player.by_phase?.[ph] ?? null }));
  const maxAbs = Math.max(...phases.map((x) => Math.abs(x.v ?? 0)), 0.01);
  const mainMetric = isBatter ? player.rae_per100_shrunk : player.runs_saved_per100_shrunk;
  const mainLabel = isBatter ? "RAE/100 balls (shrunk)" : "Runs saved/100 balls (shrunk)";
  const headline = isBatter
    ? `${Math.abs(mainMetric).toFixed(1)} more runs/100 balls than an average batter in the same situations`
    : `${Math.abs(mainMetric).toFixed(1)} runs/100 balls saved vs an average bowler in the same situations`;

  return (
    <div>
      <div style={styles.cardHeader}>
        <div>
          <h2 style={styles.playerName}>{player.name}</h2>
          <span style={styles.playerRole}>{player.role} &middot; {player.balls.toLocaleString()} balls</span>
        </div>
        <button onClick={() => onSelectPlayer(null)} style={styles.backBtn}>Back to search</button>
      </div>

      <div style={styles.headlineBox}>
        <div style={styles.headlineValue}>{sign(mainMetric)}</div>
        <div style={styles.headlineLabel}>{mainLabel}</div>
        <div style={styles.headlineDesc}>{mainMetric >= 0 ? "+" : ""}{headline}</div>
      </div>

      <div style={styles.grid}>
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>Performance by Phase</h3>
          {phases.map(({ ph, v }) => (
            <PhaseBar key={ph} phase={ph} value={v} maxAbs={maxAbs} />
          ))}
        </div>

        <div style={styles.card}>
          <h3 style={styles.cardTitle}>Season Trajectory (RAE/100)</h3>
          <SeasonLine byseason={player.by_season} />
        </div>
      </div>

      <div style={styles.statsRow}>
        <Stat label="RAE Total" value={sign(player.rae_total)} color={metricColor(player.rae_total)} />
        <Stat label="RAE/100" value={sign(player.rae_per100)} color={metricColor(player.rae_per100)} />
        <Stat label="RAE/100 (shrunk)" value={sign(player.rae_per100_shrunk)} color={metricColor(player.rae_per100_shrunk)} />
        {isBatter && (
          <Stat label="Dismissals Saved" value={sign(player.dismissals_saved)} color={metricColor(player.dismissals_saved)} />
        )}
        {!isBatter && (
          <Stat label="Wickets Above Exp." value={sign(player.wickets_above_expected)} color={metricColor(player.wickets_above_expected)} />
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, color }) {
  return (
    <div style={styles.statBox}>
      <div style={{ ...styles.statValue, color }}>{value}</div>
      <div style={styles.statLabel}>{label}</div>
    </div>
  );
}

const styles = {
  hint: { color: "#64748b", marginBottom: 16 },
  search: { width: "100%", maxWidth: 400, padding: "10px 14px", background: "#1a1f2e", border: "1px solid #2d3748", color: "#e2e8f0", borderRadius: 8, fontSize: 15, marginBottom: 12, boxSizing: "border-box" },
  searchResult: { display: "block", width: "100%", maxWidth: 400, textAlign: "left", padding: "10px 14px", background: "#1a1f2e", border: "1px solid #2d3748", color: "#60a5fa", borderRadius: 6, marginBottom: 6, cursor: "pointer", fontSize: 14 },
  searchRole: { color: "#64748b" },
  cardHeader: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24, flexWrap: "wrap", gap: 12 },
  playerName: { margin: 0, fontSize: 26, fontWeight: 700, color: "#e2e8f0" },
  playerRole: { color: "#64748b", fontSize: 14 },
  backBtn: { padding: "6px 14px", background: "#1a1f2e", border: "1px solid #2d3748", color: "#94a3b8", borderRadius: 6, cursor: "pointer", fontSize: 13 },
  headlineBox: { background: "#1a1f2e", border: "1px solid #1e2536", borderRadius: 12, padding: "24px 28px", marginBottom: 24 },
  headlineValue: { fontSize: 42, fontWeight: 700, color: "#60a5fa", lineHeight: 1 },
  headlineLabel: { fontSize: 13, color: "#64748b", marginTop: 4, marginBottom: 8 },
  headlineDesc: { fontSize: 15, color: "#94a3b8" },
  grid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginBottom: 20 },
  card: { background: "#1a1f2e", border: "1px solid #1e2536", borderRadius: 12, padding: "20px 24px" },
  cardTitle: { margin: "0 0 16px", fontSize: 14, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" },
  phaseRow: { display: "flex", alignItems: "center", gap: 10, marginBottom: 10 },
  phaseLabel: { width: 80, fontSize: 13, color: "#94a3b8", flexShrink: 0 },
  barTrack: { flex: 1, height: 8, background: "#0f1117", borderRadius: 4, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 4, transition: "width 0.3s" },
  phaseValue: { width: 50, textAlign: "right", fontSize: 13, fontWeight: 600, flexShrink: 0 },
  statsRow: { display: "flex", gap: 16, flexWrap: "wrap" },
  statBox: { background: "#1a1f2e", border: "1px solid #1e2536", borderRadius: 10, padding: "16px 20px", minWidth: 130 },
  statValue: { fontSize: 22, fontWeight: 700, marginBottom: 4 },
  statLabel: { fontSize: 12, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.04em" },
  noData: { color: "#64748b", fontSize: 13 },
};

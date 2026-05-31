import { useState, useMemo } from "react";

const PHASE_NAMES = { 0: "Powerplay (0-5)", 1: "Middle (6-14)", 2: "Death (15-19)" };

function parseKey(keyStr) {
  const s = keyStr.replace(/[()]/g, "").split(",").map((x) => x.trim());
  return { innings: parseInt(s[0]), phase: parseInt(s[1]), wickets: parseInt(s[2]) };
}

export default function SituationExplorer({ lookup }) {
  const [innings, setInnings] = useState(1);
  const [over, setOver] = useState(0);
  const [wickets, setWickets] = useState(0);
  const [rrr, setRrr] = useState(8);

  const phase = over <= 5 ? 0 : over <= 14 ? 1 : 2;
  const wicketsBin = Math.min(wickets, 6);

  const result = useMemo(() => {
    if (!lookup) return null;
    const key = `(${innings}, ${phase}, ${wicketsBin})`;
    const entry = lookup[key];
    if (!entry) {
      for (let wb = wicketsBin; wb >= 0; wb--) {
        const k2 = `(${innings}, ${phase}, ${wb})`;
        if (lookup[k2]) return lookup[k2];
      }
      return null;
    }
    return entry;
  }, [lookup, innings, phase, wicketsBin]);

  const OUTCOME_LABELS = ["Dot (0)", "1 run", "2 runs", "3 runs", "4 (boundary)", "6 (six)", "Wicket"];
  const OUTCOME_COLORS = ["#374151", "#60a5fa", "#a78bfa", "#fb923c", "#4ade80", "#facc15", "#f87171"];

  return (
    <div>
      <h2 style={styles.heading}>Situation Explorer</h2>
      <p style={styles.desc}>
        Adjust the match situation to see what a league-average player would produce on the next ball.
        This uses the lookup-table model (phase &times; wickets &times; innings).
      </p>

      <div style={styles.controls}>
        <SliderControl
          label={`Over: ${over} (${PHASE_NAMES[phase]})`}
          value={over}
          min={0}
          max={19}
          onChange={setOver}
        />
        <SliderControl
          label={`Wickets fallen: ${wickets}`}
          value={wickets}
          min={0}
          max={9}
          onChange={setWickets}
        />
        <div style={styles.radioGroup}>
          <span style={styles.radioLabel}>Innings:</span>
          {[1, 2].map((i) => (
            <label key={i} style={styles.radioOption}>
              <input
                type="radio"
                value={i}
                checked={innings === i}
                onChange={() => setInnings(i)}
                style={{ marginRight: 4 }}
              />
              {i === 1 ? "1st innings" : "2nd innings (chase)"}
            </label>
          ))}
        </div>
        {innings === 2 && (
          <SliderControl
            label={`Required Run Rate: ${rrr.toFixed(1)}`}
            value={rrr}
            min={4}
            max={24}
            step={0.5}
            onChange={setRrr}
          />
        )}
      </div>

      {result ? (
        <div style={styles.resultGrid}>
          <div style={styles.summaryBox}>
            <div style={styles.summaryLabel}>xRuns (off bat)</div>
            <div style={styles.summaryValue}>{result.xRuns.toFixed(3)}</div>
            <div style={styles.summaryNote}>expected runs per ball</div>
          </div>
          <div style={styles.summaryBox}>
            <div style={styles.summaryLabel}>xWicket</div>
            <div style={{ ...styles.summaryValue, color: "#f87171" }}>{(result.xWicket * 100).toFixed(1)}%</div>
            <div style={styles.summaryNote}>wicket probability</div>
          </div>
          <div style={styles.summaryBox}>
            <div style={styles.summaryLabel}>xRuns &times; 6</div>
            <div style={styles.summaryValue}>{(result.xRuns * 6).toFixed(2)}</div>
            <div style={styles.summaryNote}>expected over runs</div>
          </div>
        </div>
      ) : (
        <div style={styles.noData}>No data for this situation</div>
      )}

      {result && (
        <div style={styles.distCard}>
          <h3 style={styles.distTitle}>Outcome Distribution</h3>
          <div style={styles.distBars}>
            {OUTCOME_LABELS.map((label, i) => {
              const prob = result.probs?.[i] ?? 0;
              return (
                <div key={label} style={styles.distRow}>
                  <span style={styles.distLabel}>{label}</span>
                  <div style={styles.distTrack}>
                    <div
                      style={{
                        ...styles.distFill,
                        width: `${prob * 100}%`,
                        background: OUTCOME_COLORS[i],
                      }}
                    />
                  </div>
                  <span style={{ ...styles.distPct, color: OUTCOME_COLORS[i] }}>
                    {(prob * 100).toFixed(1)}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function SliderControl({ label, value, min, max, step = 1, onChange }) {
  return (
    <label style={styles.sliderLabel}>
      <span style={styles.sliderText}>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(step < 1 ? parseFloat(e.target.value) : parseInt(e.target.value))}
        style={styles.slider}
      />
    </label>
  );
}

const styles = {
  heading: { margin: "0 0 8px", fontSize: 22, fontWeight: 700, color: "#e2e8f0" },
  desc: { color: "#64748b", fontSize: 14, marginBottom: 28, maxWidth: 600 },
  controls: { background: "#1a1f2e", border: "1px solid #1e2536", borderRadius: 12, padding: "24px", marginBottom: 24, display: "flex", flexDirection: "column", gap: 20 },
  sliderLabel: { display: "flex", flexDirection: "column", gap: 8 },
  sliderText: { fontSize: 14, color: "#94a3b8", fontWeight: 500 },
  slider: { width: "100%", maxWidth: 400, accentColor: "#60a5fa" },
  radioGroup: { display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" },
  radioLabel: { fontSize: 14, color: "#94a3b8", fontWeight: 500, marginRight: 4 },
  radioOption: { fontSize: 14, color: "#e2e8f0", cursor: "pointer", display: "flex", alignItems: "center" },
  resultGrid: { display: "flex", gap: 16, marginBottom: 24, flexWrap: "wrap" },
  summaryBox: { background: "#1a1f2e", border: "1px solid #1e2536", borderRadius: 12, padding: "20px 28px", flex: 1, minWidth: 140 },
  summaryLabel: { fontSize: 12, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 },
  summaryValue: { fontSize: 36, fontWeight: 700, color: "#60a5fa", lineHeight: 1 },
  summaryNote: { fontSize: 12, color: "#475569", marginTop: 6 },
  noData: { color: "#64748b", padding: "24px 0" },
  distCard: { background: "#1a1f2e", border: "1px solid #1e2536", borderRadius: 12, padding: "24px" },
  distTitle: { margin: "0 0 20px", fontSize: 14, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" },
  distBars: { display: "flex", flexDirection: "column", gap: 10 },
  distRow: { display: "flex", alignItems: "center", gap: 12 },
  distLabel: { width: 110, fontSize: 13, color: "#94a3b8", flexShrink: 0 },
  distTrack: { flex: 1, height: 10, background: "#0f1117", borderRadius: 5, overflow: "hidden", maxWidth: 400 },
  distFill: { height: "100%", borderRadius: 5, transition: "width 0.25s" },
  distPct: { width: 44, textAlign: "right", fontSize: 13, fontWeight: 600, flexShrink: 0 },
};

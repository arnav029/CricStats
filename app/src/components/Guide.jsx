export default function Guide() {
  return (
    <div style={styles.root}>
      <h2 style={styles.pageTitle}>How to Read xRuns</h2>
      <p style={styles.intro}>
        xRuns measures how much better (or worse) a player performs compared to what an average IPL
        player would have done in the exact same match situations — same over, same wickets fallen,
        same innings. Green numbers are above average; red are below.
      </p>

      <Section title="The Core Idea">
        <p>
          Before every ball we calculate <Em>xRuns</Em>: the runs an average batter would be expected
          to score (and the wicket probability an average bowler would face) given the current over,
          wickets down, and innings. We then compare what actually happened to that expectation.
        </p>
        <p>
          The difference is <Em>RAE — Runs Above Expectation</Em>. A batter who scores more than
          expected has positive RAE; a bowler who concedes fewer runs than expected also has positive
          RAE (the sign is always "good = positive").
        </p>
      </Section>

      <Section title="Metrics Glossary">
        <MetricRow name="xRuns (per ball)">
          The baseline expected runs for one delivery in a given situation. Derived from historical
          IPL averages for that combination of phase, wickets fallen, and innings.
        </MetricRow>
        <MetricRow name="RAE Total">
          Cumulative Runs Above Expectation across every ball a player has faced or bowled in the
          dataset. Bigger absolute values just mean more deliveries — use RAE/100 to compare players
          fairly.
        </MetricRow>
        <MetricRow name="RAE/100">
          RAE per 100 balls. This is the rate metric: how many extra (or fewer) runs per 100 balls
          compared to an average player in the same situations.
        </MetricRow>
        <MetricRow name="RAE/100 (shrunk)" highlight>
          The <strong>recommended metric</strong>. Same as RAE/100 but shrunk toward zero for players
          with few balls. A batter with 50 balls could look extraordinary by luck — shrinkage pulls
          that estimate back toward league average until the sample is large enough to trust. Larger
          samples are barely affected; small samples move noticeably.
        </MetricRow>
        <MetricRow name="Dismissals Saved (batters)">
          How many fewer times the batter got out compared to an average batter facing the same
          deliveries. Positive = survived more than expected; negative = got out more than expected.
        </MetricRow>
        <MetricRow name="Wickets Above Expected (bowlers)">
          How many more wickets the bowler took compared to an average bowler in the same situations.
          Positive = more wickets than expected.
        </MetricRow>
        <MetricRow name="Runs Saved/100 (bowlers)">
          The bowler's equivalent of RAE/100. Positive means the bowler conceded fewer runs than
          expected per 100 balls; negative means they were more expensive than average.
        </MetricRow>
      </Section>

      <Section title="Match Phases">
        <div style={styles.phaseList}>
          <PhaseChip color="#60a5fa" name="Powerplay" detail="Overs 0 – 5" />
          <PhaseChip color="#a78bfa" name="Middle" detail="Overs 6 – 14" />
          <PhaseChip color="#fb923c" name="Death" detail="Overs 15 – 19" />
        </div>
        <p>
          Expectations differ substantially between phases — a boundary in the powerplay is less
          surprising than one in the death overs. xRuns accounts for this, so phase splits are
          directly comparable.
        </p>
      </Section>

      <Section title="Leaderboard Tab">
        <ul style={styles.list}>
          <li>
            <strong>Default sort:</strong> RAE/100 (shrunk) — the fairest overall ranking.
          </li>
          <li>
            <strong>Phase filter:</strong> switches the highlighted metric column to that phase's
            RAE/100. Players without data in that phase are hidden.
          </li>
          <li>
            <strong>Season filter:</strong> shows each player's RAE/100 for a single IPL season.
          </li>
          <li>
            Click any player name to jump straight to their Player Card.
          </li>
        </ul>
      </Section>

      <Section title="Player Card Tab">
        <ul style={styles.list}>
          <li>
            <strong>Headline number:</strong> the player's RAE/100 (shrunk), with a plain-English
            sentence below it.
          </li>
          <li>
            <strong>Performance by Phase:</strong> bar chart comparing powerplay / middle / death
            splits. Bar length is relative to the player's own best phase; the number is still
            RAE/100 for that phase.
          </li>
          <li>
            <strong>Season Trajectory:</strong> RAE/100 plotted year by year. The dashed line is
            zero (league average). Moving up over seasons indicates improvement.
          </li>
          <li>
            <strong>Stat boxes at the bottom:</strong> raw totals and rate metrics side by side for
            quick comparison.
          </li>
        </ul>
      </Section>

      <Section title="Situation Explorer Tab">
        <p>
          Lets you pick any match state and see what the lookup-table model predicts for the
          next ball — before any player skill is factored in. This is the baseline that RAE is
          measured against.
        </p>
        <ul style={styles.list}>
          <li>
            <strong>Over slider:</strong> automatically assigns the correct phase label.
          </li>
          <li>
            <strong>Wickets slider:</strong> wickets already fallen (0 = all 10 batters still in).
            Values above 6 are grouped together (7+ wickets down behave similarly in the model).
          </li>
          <li>
            <strong>Innings:</strong> 1st innings (batting first) or 2nd innings (chasing). The
            chase Required Run Rate slider appears for the 2nd innings but is informational — the
            current model does not yet factor RRR into xRuns.
          </li>
          <li>
            <strong>xRuns:</strong> expected runs off the bat on this delivery.
          </li>
          <li>
            <strong>xWicket %:</strong> probability a wicket falls on this delivery.
          </li>
          <li>
            <strong>xRuns × 6:</strong> project the single-ball expectation to a full over.
          </li>
          <li>
            <strong>Outcome Distribution:</strong> the model's probability for every possible ball
            outcome — dot, 1, 2, 3, 4, 6, or wicket.
          </li>
        </ul>
      </Section>

      <Section title="Colours">
        <div style={styles.colorKey}>
          <ColorRow color="#4ade80" label="Green — above average" />
          <ColorRow color="#f87171" label="Red — below average" />
          <ColorRow color="#94a3b8" label="Grey — exactly average or insufficient data" />
        </div>
      </Section>

      <div style={styles.footer}>
        Dataset covers IPL ball-by-ball data from 2017 – 2026 (511 players, minimum sample
        thresholds applied). Shrinkage uses an empirical Bayes estimate of cross-player variance.
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div style={styles.section}>
      <h3 style={styles.sectionTitle}>{title}</h3>
      <div style={styles.sectionBody}>{children}</div>
    </div>
  );
}

function MetricRow({ name, children, highlight }) {
  return (
    <div style={{ ...styles.metricRow, ...(highlight ? styles.metricHighlight : {}) }}>
      <div style={styles.metricName}>{name}</div>
      <div style={styles.metricDesc}>{children}</div>
    </div>
  );
}

function PhaseChip({ color, name, detail }) {
  return (
    <div style={{ ...styles.phaseChip, borderColor: color }}>
      <span style={{ ...styles.phaseDot, background: color }} />
      <strong style={{ color }}>{name}</strong>
      <span style={styles.phaseDetail}>{detail}</span>
    </div>
  );
}

function ColorRow({ color, label }) {
  return (
    <div style={styles.colorRow}>
      <span style={{ ...styles.colorSwatch, background: color }} />
      <span style={styles.colorLabel}>{label}</span>
    </div>
  );
}

function Em({ children }) {
  return <strong style={{ color: "#60a5fa" }}>{children}</strong>;
}

const styles = {
  root: { maxWidth: 760 },
  pageTitle: { margin: "0 0 12px", fontSize: 26, fontWeight: 700, color: "#e2e8f0" },
  intro: { fontSize: 15, color: "#94a3b8", lineHeight: 1.7, marginBottom: 32 },
  section: { marginBottom: 36 },
  sectionTitle: {
    margin: "0 0 14px",
    fontSize: 13,
    fontWeight: 700,
    color: "#64748b",
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    borderBottom: "1px solid #1e2536",
    paddingBottom: 8,
  },
  sectionBody: { fontSize: 14, color: "#94a3b8", lineHeight: 1.75 },
  metricRow: {
    display: "grid",
    gridTemplateColumns: "220px 1fr",
    gap: 16,
    padding: "12px 14px",
    borderRadius: 8,
    marginBottom: 8,
    background: "#1a1f2e",
    border: "1px solid #1e2536",
    alignItems: "start",
  },
  metricHighlight: { border: "1px solid #2563eb", background: "#1e2a42" },
  metricName: { fontSize: 13, fontWeight: 700, color: "#e2e8f0", paddingTop: 1 },
  metricDesc: { fontSize: 13, color: "#94a3b8", lineHeight: 1.6 },
  phaseList: { display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 14 },
  phaseChip: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "8px 14px",
    borderRadius: 8,
    border: "1px solid",
    background: "#1a1f2e",
  },
  phaseDot: { width: 8, height: 8, borderRadius: "50%", flexShrink: 0 },
  phaseDetail: { fontSize: 12, color: "#64748b", marginLeft: 2 },
  list: { margin: "8px 0 0 0", paddingLeft: 20, display: "flex", flexDirection: "column", gap: 8 },
  colorKey: { display: "flex", flexDirection: "column", gap: 10 },
  colorRow: { display: "flex", alignItems: "center", gap: 12 },
  colorSwatch: { width: 14, height: 14, borderRadius: 3, flexShrink: 0 },
  colorLabel: { fontSize: 14, color: "#94a3b8" },
  footer: {
    fontSize: 12,
    color: "#475569",
    borderTop: "1px solid #1e2536",
    paddingTop: 20,
    marginTop: 8,
    lineHeight: 1.6,
  },
};

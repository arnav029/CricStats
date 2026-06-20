import { useState, useEffect } from "react";
import Leaderboard from "./components/Leaderboard";
import PlayerCard from "./components/PlayerCard";
import SituationExplorer from "./components/SituationExplorer";
import Guide from "./components/Guide";

const TABS = ["Leaderboard", "Player Card", "Situation Explorer", "Guide"];

export default function App() {
  const [players, setPlayers] = useState([]);
  const [lookup, setLookup] = useState(null);
  const [activeTab, setActiveTab] = useState(0);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([
      fetch("/players.json").then((r) => {
        if (!r.ok) throw new Error(`players.json: ${r.status}`);
        return r.json();
      }),
      fetch("/lookup_table.json").then((r) => {
        if (!r.ok) throw new Error(`lookup_table.json: ${r.status}`);
        return r.json();
      }),
    ])
      .then(([p, l]) => {
        setPlayers(p);
        setLookup(l);
        setLoading(false);
      })
      .catch((e) => {
        setError(e.message);
        setLoading(false);
      });
  }, []);

  function handleSelectPlayer(player) {
    setSelectedPlayer(player);
    setActiveTab(1);
  }

  if (loading) {
    return (
      <div style={styles.loading}>
        <div style={styles.loadingText}>Loading xRuns data...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div style={styles.loading}>
        <div style={{ color: "#f87171", fontSize: 16 }}>Error: {error}</div>
      </div>
    );
  }

  return (
    <div style={styles.app}>
      <header style={styles.header}>
        <div style={styles.headerInner}>
          <h1 style={styles.title}>xRuns</h1>
          <p style={styles.subtitle}>Expected Runs &mdash; IPL ball-by-ball analytics</p>
        </div>
      </header>
      <nav style={styles.nav}>
        {TABS.map((tab, i) => (
          <button
            key={tab}
            onClick={() => setActiveTab(i)}
            style={{ ...styles.navBtn, ...(activeTab === i ? styles.navBtnActive : {}) }}
          >
            {tab}
          </button>
        ))}
      </nav>
      <main style={styles.main}>
        {activeTab === 0 && (
          <Leaderboard players={players} onSelectPlayer={handleSelectPlayer} />
        )}
        {activeTab === 1 && (
          <PlayerCard
            player={selectedPlayer}
            players={players}
            onSelectPlayer={handleSelectPlayer}
          />
        )}
        {activeTab === 2 && <SituationExplorer lookup={lookup} />}
        {activeTab === 3 && <Guide />}
      </main>
    </div>
  );
}

const styles = {
  app: {
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    minHeight: "100vh",
    background: "#0f1117",
    color: "#e2e8f0",
  },
  loading: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    height: "100vh",
    background: "#0f1117",
  },
  loadingText: { color: "#94a3b8", fontSize: 18 },
  header: {
    background: "linear-gradient(135deg, #1a1f2e 0%, #0f1117 100%)",
    borderBottom: "1px solid #1e2536",
    padding: "24px 0",
  },
  headerInner: { maxWidth: 1100, margin: "0 auto", padding: "0 24px" },
  title: { margin: 0, fontSize: 32, fontWeight: 700, color: "#60a5fa", letterSpacing: "-0.5px" },
  subtitle: { margin: "4px 0 0", fontSize: 14, color: "#64748b" },
  nav: {
    background: "#1a1f2e",
    borderBottom: "1px solid #1e2536",
    display: "flex",
    gap: 0,
    padding: "0 24px",
  },
  navBtn: {
    padding: "14px 28px",
    border: "none",
    background: "none",
    color: "#94a3b8",
    cursor: "pointer",
    fontSize: 14,
    fontWeight: 500,
    borderBottom: "2px solid transparent",
    transition: "color 0.15s, border-color 0.15s",
  },
  navBtnActive: { color: "#60a5fa", borderBottom: "2px solid #60a5fa" },
  main: { maxWidth: 1100, margin: "0 auto", padding: "32px 24px" },
};

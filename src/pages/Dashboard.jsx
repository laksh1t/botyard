// src/pages/Dashboard.jsx
import { C, FONTS } from "../styles/theme";
import { Card, Btn, Dot, Tag, PageHeader, SectionLabel, statusTagColor } from "../components/ui";

export function Dashboard({ bots, go }) {
  const running = bots.filter(b => b.status === "running").length;
  const totalDeploys = bots.reduce((acc, b) => acc + b.deploys, 0);

  const stats = [
    { label: "total bots",    val: bots.length },
    { label: "running",       val: running,      accent: C.green },
    { label: "total deploys", val: totalDeploys },
  ];

  return (
    <div>
      <PageHeader title="Dashboard" subtitle="overview of your bots" />

      {/* stat cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10, marginBottom: 28 }}>
        {stats.map(s => (
          <Card key={s.label}>
            <div style={{ fontSize: 11, color: C.textDim, fontFamily: FONTS.mono, marginBottom: 8 }}>{s.label}</div>
            <div style={{ fontSize: 30, fontWeight: 700, color: s.accent || C.bold, fontFamily: FONTS.mono }}>{s.val}</div>
          </Card>
        ))}
      </div>

      {/* bot list */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <SectionLabel>bots</SectionLabel>
        <Btn sm variant="outline" onClick={() => go("#/deploy")}>+ new</Btn>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {bots.map(bot => (
          <Card key={bot.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 18px", cursor: "pointer" }}>
            <Dot status={bot.status} />
            <span style={{ fontFamily: FONTS.mono, color: C.bold, fontSize: 13, flex: 1 }}>{bot.name}</span>
            <Tag color={bot.runtime === "python" ? "blue" : bot.runtime ? "green" : "dim"}>{bot.runtime || "—"}</Tag>
            <Tag color={statusTagColor(bot.status)}>{bot.status}</Tag>
            <span style={{ fontSize: 12, color: C.textDim, fontFamily: FONTS.mono }}>{bot.ago}</span>
          </Card>
        ))}
      </div>
    </div>
  );
}

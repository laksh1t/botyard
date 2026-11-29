// src/pages/Bots.jsx
import { C, FONTS } from "../styles/theme";
import { Card, Btn, Dot, Tag, PageHeader, statusTagColor } from "../components/ui";
import { API_URL } from "../config";

export function Bots({ bots, refreshBots, go }) {
  const handleAction = async (id, action) => {
    try {
      const token = localStorage.getItem("botyard_token");
      const res = await fetch(`${API_URL}/api/bots/${id}/${action}`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Action failed");
        return;
      }

      await refreshBots();
    } catch (e) {
      alert(`Action Error: ${e.message}`);
    }
  };

  return (
    <div>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 24 }}>
        <PageHeader title="My Bots" subtitle={`${bots.length} bots total`} />
        <Btn onClick={() => go("#/deploy")}>+ deploy</Btn>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {bots.map(bot => {
          const isRunning = bot.status === "running" || bot.status === "crashing";
          const disabled = bot.status === "pending" || bot.status === "missing";

          return (
            <Card key={bot.id}>
              {/* header row */}
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
                <Dot status={bot.status} />
                <span style={{ fontFamily: FONTS.mono, fontWeight: 700, color: C.bold, fontSize: 14, flex: 1 }}>
                  {bot.name}
                </span>
                <Tag color={bot.runtime === "python" ? "blue" : bot.runtime ? "green" : "dim"}>{bot.runtime || "—"}</Tag>
                <Tag color={statusTagColor(bot.status)}>{bot.status}</Tag>
                {(bot.deploymentStatus === "queued" || bot.deploymentStatus === "building") && (
                  <Tag color="yellow">deploying</Tag>
                )}
                {bot.deploymentStatus === "failed" && (
                  <Tag color="red" title={bot.deploymentError || ""}>last deploy failed</Tag>
                )}
              </div>

              {/* metrics */}
              <div style={{ display: "flex", gap: 28, paddingTop: 12, borderTop: `1px solid ${C.border}`, marginBottom: 14 }}>
                {[["memory", bot.memory], ["cpu", bot.cpu], ["deploys", bot.deploys], ["last deploy", bot.ago]].map(([k, v]) => (
                  <div key={k}>
                    <div style={{ fontSize: 10, color: C.textDim, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4, fontFamily: FONTS.mono }}>{k}</div>
                    <div style={{ fontSize: 13, color: C.text, fontFamily: FONTS.mono }}>{v}</div>
                  </div>
                ))}
              </div>

              {/* actions */}
              <div style={{ display: "flex", gap: 8 }}>
                <Btn sm variant="ghost" onClick={() => go("#/logs")}>logs</Btn>
                <Btn sm variant={isRunning ? "danger" : "outline"} disabled={disabled} onClick={() => handleAction(bot.id, isRunning ? "stop" : "start")}>
                  {isRunning ? "stop" : "start"}
                </Btn>
                <Btn sm variant="ghost" disabled={disabled} onClick={() => handleAction(bot.id, "restart")}>restart</Btn>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

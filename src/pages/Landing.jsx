// src/pages/Landing.jsx
import { C, FONTS } from "../styles/theme";
import { Card, Btn } from "../components/ui";

const FEATURES = [
  ["deploy from zip or github",  "upload code or paste a github url. botyard handles the rest."],
  ["real-time logs",             "live log streaming. filter by info, warn, or error."],
  ["env variable management",   "secrets are encrypted and injected at runtime. never logged."],
  ["start / stop / restart",     "full bot lifecycle control from your dashboard."],
  ["isolated containers",        "each bot gets its own container with cpu & ram limits."],
  ["deployment history",         "track every deploy. roll back when things break."],
];

export function Landing({ go }) {
  return (
    <div style={{ minHeight: "100vh", background: C.bg, fontFamily: FONTS.sans, color: C.text }}>
      {/* navbar */}
      <nav style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 40px", borderBottom: `1px solid ${C.border}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
          <div style={{
            width: 27, height: 27, borderRadius: 6, background: C.green,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: FONTS.mono, fontWeight: 700, color: "#0d1117", fontSize: 13,
          }}>B</div>
          <span style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 15, color: C.bold }}>botyard</span>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Btn sm variant="ghost" onClick={() => go("#/login")}>login</Btn>
          <Btn sm onClick={() => go("#/signup")}>sign up</Btn>
        </div>
      </nav>

      {/* hero */}
      <div style={{ maxWidth: 640, margin: "0 auto", padding: "88px 20px 64px", textAlign: "center" }}>
        <div style={{
          fontSize: 11, fontFamily: FONTS.mono, color: C.green,
          border: `1px solid ${C.green}33`, borderRadius: 4, padding: "3px 10px",
          display: "inline-block", marginBottom: 22, background: C.green + "0d",
        }}>
          v0.1.0 — early access
        </div>

        <h1 style={{ fontFamily: FONTS.mono, fontSize: "clamp(28px,5vw,48px)", fontWeight: 700, color: C.bold, margin: "0 0 16px", lineHeight: 1.2, letterSpacing: "-0.02em" }}>
          host telegram &amp; discord<br />bots. simply.
        </h1>

        <p style={{ fontSize: 15, color: C.textDim, margin: "0 auto 30px", maxWidth: 440, lineHeight: 1.7 }}>
          upload your code. botyard builds a container and runs it. supports python and node.js.
        </p>

        <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
          <Btn onClick={() => go("#/signup")} style={{ padding: "9px 22px", fontSize: 13 }}>get started →</Btn>
          <Btn variant="ghost" onClick={() => go("#/login")} style={{ padding: "9px 22px", fontSize: 13 }}>sign in</Btn>
        </div>
      </div>

      {/* features grid */}
      <div style={{ maxWidth: 820, margin: "0 auto", padding: "0 20px 80px", display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10 }}>
        {FEATURES.map(([title, desc]) => (
          <Card key={title} style={{ padding: "14px 16px" }}>
            <div style={{ fontFamily: FONTS.mono, fontSize: 11, color: C.green, marginBottom: 6 }}>$ {title}</div>
            <div style={{ fontSize: 13, color: C.textDim, lineHeight: 1.6 }}>{desc}</div>
          </Card>
        ))}
      </div>

      {/* footer */}
      <div style={{ borderTop: `1px solid ${C.border}`, padding: "18px 40px", textAlign: "center" }}>
        <span style={{ fontSize: 11, color: C.muted, fontFamily: FONTS.mono }}>
          built with express · docker · postgresql — made by a cs student who hated devops
        </span>
      </div>
    </div>
  );
}

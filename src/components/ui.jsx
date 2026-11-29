// src/components/ui.jsx
// Shared primitive components used across all pages.

import { C, FONTS } from "../styles/theme";

export function statusColor(status) {
  if (status === "running") return C.green;
  if (status === "pending") return C.yellow;
  if (status === "crashing" || status === "missing") return C.red;
  return C.muted;
}

export function statusTagColor(status) {
  if (status === "running") return "green";
  if (status === "pending") return "yellow";
  if (status === "crashing" || status === "missing") return "red";
  return "dim";
}

export function Dot({ status }) {
  const color = statusColor(status);
  return (
    <span style={{
      display: "inline-block", width: 7, height: 7, borderRadius: "50%",
      background: color, flexShrink: 0,
      boxShadow: status === "running" ? `0 0 6px ${C.green}88` : "none",
    }} />
  );
}

export function Tag({ children, color = "dim", title }) {
  const map = { green: C.green, yellow: C.yellow, red: C.red, blue: C.blue, dim: C.muted };
  const c = map[color] || C.textDim;
  return (
    <span title={title} style={{
      fontSize: 11, fontWeight: 600,
      color: c, background: c + "18", border: `1px solid ${c}33`,
      borderRadius: 4, padding: "1px 7px", letterSpacing: "0.04em",
      fontFamily: FONTS.mono,
    }}>{children}</span>
  );
}

export function Btn({ children, onClick, variant = "primary", sm, disabled, style: sx }) {
  const variants = {
    primary: { background: C.green,        color: "#0d1117", border: `1px solid ${C.green}` },
    ghost:   { background: "transparent",  color: C.text,   border: `1px solid ${C.border}` },
    danger:  { background: "transparent",  color: C.red,    border: `1px solid ${C.red}44` },
    outline: { background: "transparent",  color: C.green,  border: `1px solid ${C.green}55` },
  };
  return (
    <button
      onClick={disabled ? undefined : onClick}
      style={{
        ...variants[variant],
        padding: sm ? "5px 12px" : "8px 18px",
        borderRadius: 6, fontSize: sm ? 12 : 13, fontWeight: 600,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.4 : 1,
        fontFamily: FONTS.mono,
        transition: "opacity 0.1s",
        display: "inline-flex", alignItems: "center", gap: 6,
        ...sx,
      }}
    >{children}</button>
  );
}

export function Field({ label, value, onChange, type = "text", placeholder, mono }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      {label && (
        <label style={{ fontSize: 12, color: C.textDim, fontWeight: 600, letterSpacing: "0.04em", fontFamily: FONTS.mono }}>
          {label}
        </label>
      )}
      <input
        type={type} value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        style={{
          background: C.bg, border: `1px solid ${C.border}`, borderRadius: 6,
          padding: "8px 12px", color: C.bold, fontSize: 13, outline: "none",
          width: "100%", boxSizing: "border-box", transition: "border-color 0.1s",
          fontFamily: mono ? FONTS.mono : FONTS.sans,
        }}
        onFocus={e => e.target.style.borderColor = C.green + "77"}
        onBlur={e => e.target.style.borderColor = C.border}
      />
    </div>
  );
}

export function Card({ children, style }) {
  return (
    <div style={{
      background: C.surface, border: `1px solid ${C.border}`,
      borderRadius: 8, padding: "18px 20px", ...style,
    }}>
      {children}
    </div>
  );
}

export function SectionLabel({ children }) {
  return (
    <div style={{ fontSize: 11, color: C.textDim, fontFamily: FONTS.mono, marginBottom: 12 }}>
      // {children}
    </div>
  );
}

export function PageHeader({ title, subtitle }) {
  return (
    <div style={{ marginBottom: 24 }}>
      <h1 style={{ margin: "0 0 4px", fontSize: 20, color: C.bold, fontWeight: 700, fontFamily: FONTS.sans }}>{title}</h1>
      {subtitle && <p style={{ margin: 0, fontSize: 13, color: C.textDim }}>{subtitle}</p>}
    </div>
  );
}

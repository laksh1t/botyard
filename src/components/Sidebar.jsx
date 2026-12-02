// src/components/Sidebar.jsx
import { C, FONTS } from "../styles/theme";
import { NAV_LINKS } from "../data/mockData";

export function Sidebar({ hash, user, onLogout }) {
  return (
    <aside style={{
      width: 200, position: "fixed", top: 0, left: 0, height: "100vh",
      background: C.surface, borderRight: `1px solid ${C.border}`,
      display: "flex", flexDirection: "column", zIndex: 10,
    }}>
      {/* logo */}
      <div style={{ padding: "16px 14px", borderBottom: `1px solid ${C.border}`, display: "flex", alignItems: "center", gap: 9 }}>
        <div style={{
          width: 28, height: 28, borderRadius: 6, background: C.green,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: FONTS.mono, fontWeight: 700, color: "#0d1117", fontSize: 14,
        }}>B</div>
        <span style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 15, color: C.bold }}>botyard</span>
      </div>

      {/* nav links */}
      <nav style={{ flex: 1, padding: "10px 8px" }}>
        {NAV_LINKS.map(link => {
          const active = hash === link.href;
          return (
            <a key={link.href} href={link.href} style={{
              display: "flex", alignItems: "center", gap: 9,
              padding: "8px 10px", borderRadius: 6, marginBottom: 2,
              textDecoration: "none", fontSize: 13,
              color: active ? C.bold : C.textDim,
              background: active ? C.muted + "55" : "transparent",
              fontFamily: FONTS.sans, fontWeight: active ? 600 : 400,
              transition: "all 0.1s",
            }}>
              <span style={{ fontSize: 13, width: 16, textAlign: "center", color: active ? C.green : C.muted }}>
                {link.icon}
              </span>
              {link.label}
            </a>
          );
        })}
      </nav>

      {/* user footer */}
      <div style={{ padding: "12px 14px", borderTop: `1px solid ${C.border}`, display: "flex", alignItems: "center", gap: 9 }}>
        <div style={{
          width: 28, height: 28, borderRadius: "50%", background: C.muted,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 12, fontWeight: 700, color: C.bold, fontFamily: FONTS.mono,
        }}>
          {(user?.name || "U")[0].toUpperCase()}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12, color: C.text, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {user?.name}
          </div>
          <div style={{ fontSize: 11, color: C.textDim }}>hobby plan</div>
        </div>
        <button type="button" onClick={onLogout} title="Log out" aria-label="Log out" style={{
          background: "none", border: "none", padding: 0, cursor: "pointer",
          color: C.textDim, fontSize: 13, fontFamily: FONTS.sans,
        }}>↩</button>
      </div>
    </aside>
  );
}

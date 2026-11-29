// src/pages/Auth.jsx
import { useState } from "react";
import { C, FONTS } from "../styles/theme";
import { Card, Btn, Field } from "../components/ui";
import { API_URL } from "../config";

export function Auth({ onAuth, initMode }) {
  const [mode,     setMode]     = useState(initMode);
  const [name,     setName]     = useState("");
  const [email,    setEmail]    = useState("");
  const [password, setPassword] = useState("");
  const [busy,     setBusy]     = useState(false);

  const handleSubmit = async () => {
    setBusy(true);
    try {
      const endpoint = mode === "signup" ? '/api/auth/signup' : '/api/auth/login';
      const body = mode === "signup" ? { email, password, name } : { email, password };

      const res = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Authentication failed");

      if (mode === "signup") {
        alert("Account created! You can now sign in.");
        setMode("login");
      } else {
        localStorage.setItem("botyard_token", data.token);
        onAuth({ email: data.user.email, name: data.user.name || email.split("@")[0] });
      }
    } catch (e) {
      alert("Auth Error: " + e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{
      minHeight: "100vh", background: C.bg,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontFamily: FONTS.sans,
    }}>
      <div style={{ width: 360, padding: "0 16px" }}>
        {/* logo */}
        <div style={{ display: "flex", alignItems: "center", gap: 9, justifyContent: "center", marginBottom: 32 }}>
          <div style={{
            width: 30, height: 30, borderRadius: 6, background: C.green,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: FONTS.mono, fontWeight: 700, color: "#0d1117", fontSize: 15,
          }}>B</div>
          <span style={{ fontFamily: FONTS.mono, fontWeight: 700, fontSize: 16, color: C.bold }}>botyard</span>
        </div>

        <Card>
          {/* mode toggle */}
          <div style={{ display: "flex", background: C.bg, borderRadius: 6, padding: 3, marginBottom: 20 }}>
            {["login", "signup"].map(m => (
              <button key={m} onClick={() => setMode(m)} style={{
                flex: 1, padding: "6px 0", border: "none", cursor: "pointer", borderRadius: 4,
                background: mode === m ? C.surface : "transparent",
                color: mode === m ? C.bold : C.textDim,
                fontSize: 12, fontWeight: 600, fontFamily: FONTS.mono,
              }}>{m}</button>
            ))}
          </div>

          {/* fields */}
          <div style={{ display: "flex", flexDirection: "column", gap: 13 }}>
            {mode === "signup" && (
              <Field label="name" value={name} onChange={setName} placeholder="your name" />
            )}
            <Field label="email"    value={email}    onChange={setEmail}    type="email"    placeholder="you@example.com" />
            <Field label="password" value={password} onChange={setPassword} type="password" placeholder="••••••••" />
          </div>

          <Btn
            onClick={handleSubmit}
            disabled={busy || !email || !password}
            style={{ marginTop: 18, width: "100%", justifyContent: "center" }}
          >
            {busy ? "..." : mode === "login" ? "sign in →" : "create account →"}
          </Btn>
        </Card>

        <p style={{ textAlign: "center", marginTop: 14, fontSize: 12, color: C.textDim, fontFamily: FONTS.mono }}>
          free tier · no credit card needed
        </p>
      </div>
    </div>
  );
}

// src/App.jsx
// Root component. Handles routing and top-level state (user, bots).

import { useState, useEffect } from "react";
import { useRoute }   from "./hooks/useRoute";
import { globalCss }  from "./styles/global";
import { Sidebar }    from "./components/Sidebar";
import { Dashboard }  from "./pages/Dashboard";
import { Bots }       from "./pages/Bots";
import { Deploy }     from "./pages/Deploy";
import { Logs }       from "./pages/Logs";
import { Settings }   from "./pages/Settings";
import { Auth }       from "./pages/Auth";
import { Landing }    from "./pages/Landing";
import { C } from "./styles/theme";
import { API_URL } from "./config";

const parseJwt = (token) => {
  try { return JSON.parse(atob(token.split('.')[1])); } catch (e) { return null; }
};

export default function App() {
  const { hash, go } = useRoute();
  const [user, setUser] = useState(null);
  const [bots, setBots] = useState([]);
  const [authLoading, setAuthLoading] = useState(true);

  async function refreshBots() {
    const token = localStorage.getItem("botyard_token");
    if (!token) return;

    try {
      const res = await fetch(`${API_URL}/api/bots`, {
        headers: { "Authorization": `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.bots) {
        setBots(data.bots.map(b => ({
          id: b.id,
          name: b.name,
          runtime: b.runtime,
          status: b.status,
          memory: b.memory,
          cpu: b.cpu,
          deploys: b.deploys || 0,
          ago: b.ago || "just now",
          deploymentStatus: b.deployment_status,
          deploymentError: b.deployment_error
        })));
      }
    } catch (e) {
      console.error("Failed to sync bots:", e);
    }
  }

  useEffect(() => {
    const token = localStorage.getItem("botyard_token");
    if (token) {
      const decoded = parseJwt(token);
      if (decoded && decoded.exp * 1000 > Date.now()) {
        setUser({ email: decoded.email, name: decoded.name || decoded.email.split("@")[0] });
        refreshBots();
      } else {
        localStorage.removeItem("botyard_token");
      }
    }
    setAuthLoading(false);
  }, []);

  const handleAuth = (u) => {
    setUser(u);
    go("#/dashboard");
  };

  const handleLogout = () => {
    localStorage.removeItem("botyard_token");
    setUser(null);
    setBots([]);
    go("#/");
  };

  if (authLoading) return <div style={{ background: C.bg, minHeight: '100vh', color: C.textDim, display: "flex", justifyContent: "center", alignItems: "center" }}>Loading...</div>;

  // ── public routes (no sidebar) ──────────────────────────────────────
  if (!user) {
    if (hash === "#/login")  return <Auth onAuth={handleAuth} initMode="login" />;
    if (hash === "#/signup") return <Auth onAuth={handleAuth} initMode="signup" />;
    return <Landing go={go} />;
  }

  // ── authenticated routes ────────────────────────────────────────────
  const renderPage = () => {
    switch (hash) {
      case "#/dashboard": return <Dashboard bots={bots} go={go} />;
      case "#/bots":      return <Bots bots={bots} refreshBots={refreshBots} go={go} />;
      case "#/deploy":    return <Deploy refreshBots={refreshBots} go={go} />;
      case "#/logs":      return <Logs bots={bots} />;
      case "#/settings":  return <Settings user={user} />;
      default:            return <Dashboard bots={bots} go={go} />;
    }
  };

  return (
    <>
      <style>{globalCss}</style>
      <div style={{ display: "flex", minHeight: "100vh" }}>
        <Sidebar hash={hash} user={user} onLogout={handleLogout} />
        <main style={{ marginLeft: 200, flex: 1, padding: "32px 36px", background: C.bg, minHeight: "100vh" }}>
          {renderPage()}
        </main>
      </div>
    </>
  );
}

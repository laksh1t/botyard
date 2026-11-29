import { useState, useRef, useEffect } from "react";
import { C, FONTS } from "../styles/theme";
import { Card, Btn, Field, SectionLabel, PageHeader } from "../components/ui";
import { API_URL } from "../config";

const STEPS = ["configure", "source", "env vars", "review"];

function StepBar({ current }) {
  return (
    <div style={{ display: "flex", marginBottom: 28, borderBottom: `1px solid ${C.border}` }}>
      {STEPS.map((label, i) => {
        const n = i + 1;
        const active = current === n;
        const done   = current > n;
        return (
          <div key={label} style={{
            flex: 1, paddingBottom: 10, textAlign: "center",
            fontSize: 12, fontFamily: FONTS.mono,
            color: active ? C.green : done ? C.textDim : C.muted,
            borderBottom: active ? `2px solid ${C.green}` : "2px solid transparent",
          }}>
            {done ? "✓ " : `${n}. `}{label}
          </div>
        );
      })}
    </div>
  );
}


export function Deploy({ refreshBots, go }) {
  const [step, setStep]       = useState(1);
  const [name, setName]       = useState("");
  const [runtime, setRuntime] = useState("python");
  const [source, setSource]   = useState("zip");
  const [repo, setRepo]       = useState("");
  const [zipFile, setZipFile] = useState(null);
  const [envs, setEnvs]       = useState([{ k: "BOT_TOKEN", v: "" }]);
  const [busy, setBusy]       = useState(false);
  const [deployStatus, setDeployStatus] = useState("none"); // "none", "queued", "building", "done"
  
  const fileInputRef = useRef(null);
  const pollRef = useRef(null);

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  const addEnv = () => setEnvs(e => [...e, { k: "", v: "" }]);
  const removeEnv = (i) => setEnvs(e => e.filter((_, idx) => idx !== i));
  const updateEnv = (i, field, val) => setEnvs(e => e.map((x, idx) => idx === i ? { ...x, [field]: val } : x));

  const handleDeploy = async () => {
    setBusy(true);
    try {
      const token = localStorage.getItem("botyard_token");
      const appName = name.trim().toLowerCase();
      
      const envDict = {};
      envs.forEach(e => { if (e.k.trim()) envDict[e.k.trim()] = e.v; });

      let body, headers;
      if (source === "zip" && zipFile) {
        body = new FormData();
        body.append("appName", appName);
        body.append("envVars", JSON.stringify(envDict));
        body.append("sourceFile", zipFile);
        headers = { "Authorization": `Bearer ${token}` }; // Browser sets multipart boundary
      } else {
        body = JSON.stringify({
          appName,
          githubUrl: repo || null,
          envVars: envDict
        });
        headers = { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}` 
        };
      }

      const res = await fetch(`${API_URL}/api/bots/deploy`, {
        method: "POST",
        headers,
        body
      });

      const data = await res.json();
      if (!res.ok) {
        alert(`Deploy error: ${data.error}`);
        setBusy(false);
        return;
      }

      const botId = data.bot.id;
      setDeployStatus("queued");

      let pollTicks = 0;

      // Polling loop to wait for backend queue
      pollRef.current = setInterval(async () => {
        pollTicks += 1;
        if (pollTicks >= 200) {
          clearInterval(pollRef.current);
          pollRef.current = null;
          alert("Deploy is taking too long. Check the Bots page later.");
          setBusy(false);
          setDeployStatus("none");
          return;
        }

        try {
          const pollRes = await fetch(`${API_URL}/api/bots`, {
            headers: { "Authorization": `Bearer ${token}` }
          });
          const pollData = await pollRes.json();
          const currentBot = pollData.bots.find(b => b.id === botId);

          if (currentBot) {
            if (currentBot.deployment_status === 'queued') {
              setDeployStatus("queued");
            } else if (currentBot.deployment_status === 'building') {
              setDeployStatus("building");
            } else if (currentBot.deployment_status === 'succeeded') {
              clearInterval(pollRef.current);
              pollRef.current = null;
              setDeployStatus("done");
              await refreshBots();
              setTimeout(() => go("#/"), 1500);
            } else if (currentBot.deployment_status === 'failed') {
              clearInterval(pollRef.current);
              pollRef.current = null;
              alert(`Deploy failed: ${currentBot.deployment_error || "check the build logs"}`);
              setDeployStatus("none");
              setBusy(false);
            }
          }
        } catch (err) {
          console.error(err);
        }
      }, 1500);

    } catch (e) {
      alert("Network error: " + e.message);
      setBusy(false);
    }
  };

  const reset = () => {
    setDeployStatus("none"); setStep(1); setName(""); setRepo(""); setZipFile(null);
    setEnvs([{ k: "BOT_TOKEN", v: "" }]); setBusy(false);
  };

  if (deployStatus === "done") {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: 360, gap: 10 }}>
        <div style={{ fontFamily: FONTS.mono, color: C.green, fontSize: 15 }}>✓ deployed successfully</div>
        <div style={{ color: C.textDim, fontSize: 13, fontFamily: FONTS.mono }}>{name} is running</div>
        <div style={{ marginTop: 8 }}>
          <Btn sm variant="ghost" onClick={reset}>deploy another</Btn>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 560 }}>
      <PageHeader title="Deploy a Bot" subtitle="four steps. no devops knowledge needed." />
      <StepBar current={step} />

      {/* step 1 — configure */}
      {step === 1 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div>
            <Field label="bot name" value={name} onChange={setName} placeholder="my-telegram-bot" mono />
            <div style={{ fontSize: 11, marginTop: 6, color: C.textDim }}>lowercase letters, numbers and hyphens, 2-39 characters</div>
          </div>

          <div>
            <div style={{ fontSize: 12, color: C.textDim, marginBottom: 8, fontFamily: FONTS.mono }}>runtime</div>
            <div style={{ display: "flex", gap: 10 }}>
              {[["python", "🐍"], ["node", "🟢"]].map(([r, icon]) => (
                <div key={r} onClick={() => setRuntime(r)} style={{
                  flex: 1, padding: "12px 14px", borderRadius: 6, cursor: "pointer",
                  border: `1px solid ${runtime === r ? C.green + "55" : C.border}`,
                  background: runtime === r ? C.green + "0d" : C.bg,
                  transition: "all 0.1s",
                }}>
                  <div style={{ fontSize: 18, marginBottom: 5 }}>{icon}</div>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 12, color: runtime === r ? C.green : C.text }}>{r}</div>
                </div>
              ))}
            </div>
          </div>

          <Btn onClick={() => name.trim() && setStep(2)} disabled={!name.trim()}>next →</Btn>
        </div>
      )}

      {/* step 2 — source */}
      {step === 2 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", gap: 8 }}>
            {[["zip", "upload .zip"], ["github", "github repo"]].map(([v, l]) => (
              <div key={v} onClick={() => setSource(v)} style={{
                flex: 1, padding: "10px", borderRadius: 6, cursor: "pointer", textAlign: "center",
                border: `1px solid ${source === v ? C.green + "55" : C.border}`,
                background: source === v ? C.green + "0d" : C.bg, transition: "all 0.1s",
                fontSize: 12, fontFamily: FONTS.mono, color: source === v ? C.green : C.text,
              }}>{l}</div>
            ))}
          </div>

          {source === "zip" ? (
            <div 
              onClick={() => fileInputRef.current?.click()}
              style={{
                border: `1.5px dashed ${C.muted}`, borderRadius: 8, padding: "36px 20px",
                textAlign: "center", cursor: "pointer", color: zipFile ? C.green : C.textDim,
                fontFamily: FONTS.mono, fontSize: 12,
              }}
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={e => setZipFile(e.target.files[0])} 
                accept=".zip" 
                style={{ display: "none" }} 
              />
              {zipFile ? `Selected: ${zipFile.name}` : "drop .zip here or click to upload"}
              <div style={{ fontSize: 11, marginTop: 6, color: C.muted }}>max 50mb</div>
            </div>
          ) : (
            <Field label="repo url" value={repo} onChange={setRepo} placeholder="https://github.com/you/bot" mono />
          )}

          <div style={{ display: "flex", gap: 8 }}>
            <Btn variant="ghost" onClick={() => setStep(1)}>← back</Btn>
            <Btn onClick={() => setStep(3)} disabled={source === "zip" && !zipFile}>next →</Btn>
          </div>
        </div>
      )}

      {/* step 3 — env vars */}
      {step === 3 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <SectionLabel>environment variables</SectionLabel>
            <Btn sm variant="ghost" onClick={addEnv}>+ add</Btn>
          </div>

          {envs.map((e, i) => (
            <div key={i} style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input value={e.k} onChange={ev => updateEnv(i, "k", ev.target.value)} placeholder="KEY"
                style={{ flex: 1, background: C.bg, border: `1px solid ${C.border}`, borderRadius: 6, padding: "7px 10px", color: C.bold, fontSize: 12, fontFamily: FONTS.mono, outline: "none" }} />
              <input value={e.v} onChange={ev => updateEnv(i, "v", ev.target.value)} placeholder="value" type="password"
                style={{ flex: 2, background: C.bg, border: `1px solid ${C.border}`, borderRadius: 6, padding: "7px 10px", color: C.bold, fontSize: 12, fontFamily: FONTS.mono, outline: "none" }} />
              {envs.length > 1 && (
                <button onClick={() => removeEnv(i)} style={{ background: "none", border: "none", color: C.muted, cursor: "pointer", fontSize: 16 }}>×</button>
              )}
            </div>
          ))}

          <div style={{ fontSize: 12, color: C.textDim, background: C.bg, border: `1px solid ${C.border}`, borderRadius: 6, padding: "8px 12px", fontFamily: FONTS.mono }}>
            # encrypted at rest. not visible in logs.
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <Btn variant="ghost" onClick={() => setStep(2)}>← back</Btn>
            <Btn onClick={() => setStep(4)}>next →</Btn>
          </div>
        </div>
      )}

      {/* step 4 — review & deploy */}
      {step === 4 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <Card style={{ background: C.bg }}>
            <SectionLabel>review</SectionLabel>
            {[
              ["name",     name],
              ["runtime",  runtime],
              ["source",   source === "zip" ? (zipFile?.name || "zip upload") : repo || "github"],
              ["env vars", `${envs.filter(e => e.k).length} set`],
            ].map(([k, v]) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "7px 0", borderBottom: `1px solid ${C.border}` }}>
                <span style={{ fontSize: 12, color: C.textDim, fontFamily: FONTS.mono }}>{k}</span>
                <span style={{ fontSize: 12, color: C.bold,    fontFamily: FONTS.mono }}>{v}</span>
              </div>
            ))}
          </Card>

          {busy && deployStatus === "building" && (
            <div style={{ fontFamily: FONTS.mono, fontSize: 12, display: "flex", flexDirection: "column", gap: 5, color: C.textDim }}>
              <div style={{ color: C.green }}>▶ building docker image...</div>
              <div>▶ installing dependencies...</div>
              <div style={{ opacity: 0.5 }}>▶ starting container...</div>
            </div>
          )}

          {busy && deployStatus === "queued" && (
            <div style={{ fontFamily: FONTS.mono, fontSize: 12, display: "flex", flexDirection: "column", gap: 5, color: C.textDim }}>
              <div style={{ color: C.bold }}>⏸ your process is queued</div>
              <div style={{ opacity: 0.5 }}>waiting for available worker...</div>
            </div>
          )}

          <div style={{ display: "flex", gap: 8 }}>
            <Btn variant="ghost" onClick={() => setStep(3)} disabled={busy}>← back</Btn>
            <Btn onClick={handleDeploy} disabled={busy} style={{ flex: 1 }}>
              {busy ? "deploying..." : "deploy →"}
            </Btn>
          </div>
        </div>
      )}
    </div>
  );
}

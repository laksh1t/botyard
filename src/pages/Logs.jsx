// src/pages/Logs.jsx
import { useState, useEffect, useRef } from "react";
import { C, FONTS } from "../styles/theme";
import { Dot, PageHeader } from "../components/ui";
import { API_URL } from "../config";

const STREAM_COLOR = { STDOUT: C.blue, STDERR: C.red };
const STREAMS = ["ALL", "STDOUT", "STDERR"];

function getNow() {
  const d = new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map(n => String(n).padStart(2, "0"))
    .join(":");
}

export function Logs({ bots }) {
  const [selectedId, setSelectedId] = useState(bots[0]?.id ?? "");
  const [filter, setFilter]         = useState("ALL");
  const [lines, setLines]           = useState([]);
  const [connectionState, setConnectionState] = useState("Disconnected");
  
  const endRef = useRef(null);
  const containerRef = useRef(null);
  const selectedBot = bots.find(b => b.id === selectedId);
  const selectedStatus = selectedBot?.status;

  useEffect(() => {
    if (!selectedId && bots.length > 0) {
      setSelectedId(bots[0].id);
    }
  }, [selectedId, bots]);

  // parse raw docker stream logs into { ts, stream, msg }
  const parseLogLine = (logObj) => {
    const line = typeof logObj === 'string' ? logObj : (logObj?.line || "");
    const streamRaw = typeof logObj === 'string' ? "STDOUT" : (logObj?.stream || "STDOUT");
    const stream = streamRaw.toUpperCase();

    const parts = line.split(' ');
    const tsRaw = parts[0];
    const rest = parts.slice(1).join(' ');
    
    if (!tsRaw.includes('T')) return { ts: getNow(), stream, msg: line };
    
    try {
      const d = new Date(tsRaw);
      const ts = [d.getHours(), d.getMinutes(), d.getSeconds()]
        .map(n => String(n).padStart(2, "0")).join(":");
        
      return { ts, stream, msg: rest };
    } catch {
      return { ts: getNow(), stream, msg: line };
    }
  };

  useEffect(() => {
    if (!selectedId) return;

    setLines([]); // Instantly clear old terminal when switching bots

    if (selectedStatus === "pending" || selectedStatus === "missing") {
      setConnectionState("No container");
      return;
    }

    setConnectionState("Connecting...");

    const token = localStorage.getItem("botyard_token");
    if (!token) return;

    const es = new EventSource(`${API_URL}/api/bots/${selectedId}/logs?token=${token}`);
    let buffer = [];

    es.onopen = () => {
      setConnectionState("Live");
    };

    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.stream) {
          buffer.push(parseLogLine(data));
        }
      } catch (err) {}
    };

    es.onerror = (e) => {
      console.error("SSE Connection Error", e);
      setConnectionState("Disconnected");
      es.close();
    };

    // Batch updates every 100ms to prevent React render-thrashing under heavy load
    const flushInterval = setInterval(() => {
      if (buffer.length > 0) {
        const currentBuffer = [...buffer];
        buffer = [];
        
        setLines(prev => {
          const next = [...prev, ...currentBuffer];
          // Protect browser memory by capping at 1000 lines
          return next.slice(-1000);
        });
      }
    }, 100);

    return () => {
      // Safely sever connection and clear flush timer before applying next effect
      es.close();
      clearInterval(flushInterval);
      setConnectionState("Disconnected");
    };
  }, [selectedId, selectedStatus]);

  useEffect(() => {
    if (!containerRef.current || !endRef.current) return;
    
    const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 50; // 50px wiggle room
    
    // Smart scroll: only hijack scroll position if the user is already at the bottom
    if (isNearBottom) {
      endRef.current.scrollIntoView({ behavior: "auto" });
    }
  }, [lines]);

  const displayed = filter === "ALL" ? lines : lines.filter(l => l.stream === filter);

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
        <PageHeader title="Logs" subtitle="real-time container output" />

        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {/* bot selector */}
          <select
            value={selectedId}
            onChange={e => setSelectedId(Number(e.target.value))}
            style={{
              background: C.surface, border: `1px solid ${C.border}`, borderRadius: 6,
              color: C.text, padding: "5px 10px", fontSize: 12, outline: "none",
              fontFamily: FONTS.mono,
            }}
          >
            {bots.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>

          {/* stream filters */}
          {STREAMS.map(f => (
            <button key={f} onClick={() => setFilter(f)} style={{
              padding: "4px 9px",
              border: `1px solid ${filter === f ? C.green + "44" : C.border}`,
              background: filter === f ? C.green + "10" : "transparent",
              color: filter === f ? C.green : C.textDim,
              borderRadius: 5, cursor: "pointer",
              fontSize: 11, fontFamily: FONTS.mono, fontWeight: 600,
            }}>{f}</button>
          ))}
        </div>
      </div>

      {/* terminal */}
      <div 
        ref={containerRef}
        style={{
        background: "#0d1117", border: `1px solid ${C.border}`, borderRadius: 8,
        height: 460, overflowY: "auto", padding: "14px 0",
        fontFamily: FONTS.mono, fontSize: 12,
      }}>
        {/* terminal header */}
        <div style={{ padding: "0 16px 10px", borderBottom: `1px solid ${C.border}`, marginBottom: 10, display: "flex", alignItems: "center", gap: 8 }}>
          <Dot status={selectedBot?.status || "stopped"} />
          <span style={{ color: C.textDim, fontSize: 11 }}>{selectedBot?.name} — {connectionState}</span>
        </div>

        {/* log lines */}
        {displayed.map((log, i) => (
          <div key={i} style={{ display: "flex", gap: 14, padding: "2px 16px", lineHeight: 1.8 }}>
            <span style={{ color: C.muted, flexShrink: 0 }}>{log.ts}</span>
            <span style={{ color: STREAM_COLOR[log.stream] || C.textDim, flexShrink: 0, width: 50 }}>{log.stream}</span>
            <span style={{ color: log.stream === "STDERR" ? C.red : C.text }}>{log.msg}</span>
          </div>
        ))}
        <div ref={endRef} />
      </div>
    </div>
  );
}

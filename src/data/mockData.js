// src/data/mockData.js

export const INITIAL_BOTS = [
  { id: "1", name: "automod-bot",  runtime: "python", status: "running", memory: "112 MB", cpu: "1.4%", deploys: 4, ago: "2h ago" },
  { id: "2", name: "giveaway-bot", runtime: "node",   status: "stopped", memory: "—",      cpu: "—",    deploys: 2, ago: "5d ago" },
  { id: "3", name: "music-bot",    runtime: "node",   status: "running", memory: "241 MB", cpu: "4.8%", deploys: 7, ago: "1h ago" },
];

export const SEED_LOGS = [
  { ts: "10:42:01", lvl: "INFO",  msg: "bot process started" },
  { ts: "10:42:02", lvl: "INFO",  msg: "connecting to telegram api..." },
  { ts: "10:42:03", lvl: "INFO",  msg: "connected. polling for updates" },
  { ts: "10:44:11", lvl: "INFO",  msg: "got /start from @alexdev" },
  { ts: "10:45:33", lvl: "WARN",  msg: "rate limit: 28/30 req/s" },
  { ts: "10:50:17", lvl: "ERROR", msg: "external api timeout (5000ms)" },
  { ts: "10:50:18", lvl: "INFO",  msg: "retrying... (1/3)" },
  { ts: "10:50:20", lvl: "INFO",  msg: "retry succeeded" },
];

export const NAV_LINKS = [
  { href: "#/dashboard", icon: "▦", label: "Dashboard" },
  { href: "#/bots",      icon: "◈", label: "Bots" },
  { href: "#/deploy",    icon: "↑", label: "Deploy" },
  { href: "#/logs",      icon: "≡", label: "Logs" },
  { href: "#/settings",  icon: "⚙", label: "Settings" },
];

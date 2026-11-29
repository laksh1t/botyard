// src/styles/global.js
import { C } from "./theme";

export const globalCss = `
  @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap');
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: ${C.bg}; }
  ::-webkit-scrollbar { width: 5px; }
  ::-webkit-scrollbar-thumb { background: ${C.border}; border-radius: 3px; }
  select option { background: ${C.surface}; }
  input::placeholder { color: ${C.muted}; }
`;

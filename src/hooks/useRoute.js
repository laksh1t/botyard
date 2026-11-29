// src/hooks/useRoute.js
import { useState, useEffect } from "react";

export function useRoute() {
  const [hash, setHash] = useState(window.location.hash || "#/");

  useEffect(() => {
    const handleHashChange = () => setHash(window.location.hash || "#/");
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  const go = (path) => { window.location.hash = path; };

  return { hash, go };
}

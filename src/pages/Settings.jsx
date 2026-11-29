// src/pages/Settings.jsx
import { useState } from "react";
import { C, FONTS } from "../styles/theme";
import { Card, Btn, Field, SectionLabel, PageHeader } from "../components/ui";

export function Settings({ user }) {
  const [name,  setName]  = useState(user?.name  || "");
  const [email, setEmail] = useState(user?.email || "");

  return (
    <div style={{ maxWidth: 500 }}>
      <PageHeader title="Settings" subtitle="account & preferences" />

      {/* profile */}
      <Card style={{ marginBottom: 10 }}>
        <SectionLabel>profile</SectionLabel>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <Field label="name"  value={name}  onChange={setName} />
          <Field label="email" value={email} onChange={setEmail} type="email" />
        </div>
        <div style={{ marginTop: 16 }}>
          <Btn sm>save</Btn>
        </div>
      </Card>

      {/* plan */}
      <Card style={{ marginBottom: 10 }}>
        <SectionLabel>plan</SectionLabel>
        <div style={{ fontSize: 13, color: C.text, marginBottom: 14 }}>
          on <span style={{ color: C.green, fontFamily: FONTS.mono }}>hobby</span> — 3 bots, 512 MB RAM per container
        </div>
        <Btn sm variant="outline">upgrade to pro</Btn>
      </Card>

      {/* danger zone */}
      <Card style={{ borderColor: C.red + "33" }}>
        <SectionLabel>danger zone</SectionLabel>
        <div style={{ fontSize: 13, color: C.textDim, marginBottom: 14 }}>
          permanently deletes your account and all bots.
        </div>
        <Btn sm variant="danger">delete account</Btn>
      </Card>
    </div>
  );
}

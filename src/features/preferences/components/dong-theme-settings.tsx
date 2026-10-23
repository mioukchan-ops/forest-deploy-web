"use client";

import { useEffect, useState } from "react";
import { EditorForm } from "@/shared/components/editor-form";
import { ThemeSettingsFields } from "./theme-settings-fields";
import { personalThemeStyle } from "../domain/personal-theme";
import { effectiveMode, nextScheduleBoundary, readThemeChoice, type ThemeChoice } from "../domain/theme-choice";
import { themeSettingsStrings as text } from "@/constants/strings/theme-settings-strings";

export type { ThemeChoice } from "../domain/theme-choice";
const defaultChoice: ThemeChoice = { theme: "palette-royal", mode: "light", auto_enabled: false, manual_until: null, custom_colors: {} };

function applyChoice(choice: ThemeChoice) {
  const root = document.documentElement;
  const mode = effectiveMode(choice);
  root.dataset.theme = choice.theme;
  root.dataset.colorMode = mode;
  for (const key of ["--color-accent-readable", "--color-page-background", "--color-panel-background", "--color-card-background", "--color-text", "--color-text-muted", "--color-button-text", "--color-border", "--color-accent", "--color-accent-hover", "--color-on-accent", "--color-accent-soft", "--color-focus", "--custom-panel-background", "--custom-panel-text"]) root.style.removeProperty(key);
  for (const [key, value] of Object.entries(personalThemeStyle({ theme: choice.theme, color_mode: mode, custom_colors: choice.custom_colors }))) root.style.setProperty(key, value);
}

export function DongThemeSettings({ initialChoice, hidden, browserId }: { initialChoice?: ThemeChoice; hidden: boolean; browserId: string }) {
  const [saved, setSaved] = useState(initialChoice ?? defaultChoice);
  const [revision, setRevision] = useState(0);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let choice = initialChoice ?? defaultChoice;
    if (browserId) {
      try {
        choice = readThemeChoice(JSON.parse(localStorage.getItem(`forest-deploy:theme:${browserId}`) || "null")) ?? choice;
      } catch { /* Invalid browser data uses the default theme. */ }
      setSaved(choice);
      setRevision((value) => value + 1);
    }
    applyChoice(choice);
    const timer = window.setInterval(() => setTick((value) => value + 1), 60_000);
    return () => window.clearInterval(timer);
  }, [initialChoice, browserId]);
  useEffect(() => { applyChoice(saved); }, [saved, tick]);

  return <section className="erp-card dong-theme-settings" hidden={hidden} aria-label={text.title}>
    <h2>{text.title}</h2>
    <p className="erp-help">이 브라우저에 저장됩니다.</p>
    <EditorForm key={revision} embedded draftKey={false} title={text.title} initial={saved} normalize={(value) => value}
      close={() => setRevision((value) => value + 1)}
      save={async (draft) => {
        localStorage.setItem(`forest-deploy:theme:${browserId}`, JSON.stringify(draft));
        setSaved(draft);
        applyChoice(draft);
      }}>
      {(draft, change, { busy }) => <ThemeSettingsFields
        preferences={{ theme: draft.theme, color_mode: effectiveMode(draft), custom_colors: draft.custom_colors }}
        darkMode={effectiveMode(draft) === "dark"}
        automatic={draft.auto_enabled}
        modeHelp={text.modeHelp}
        disabled={busy}
        onDark={(checked) => change({ ...draft, mode: checked ? "dark" : "light", manual_until: draft.auto_enabled ? nextScheduleBoundary() : null })}
        onAutomatic={(checked) => change({ ...draft, mode: effectiveMode(draft), auto_enabled: checked, manual_until: checked ? nextScheduleBoundary() : null })}
        onTheme={(theme) => change({ ...draft, theme, custom_colors: {} })}
        onColors={(custom_colors) => change({ ...draft, custom_colors })}
      />}
    </EditorForm>
  </section>;
}

import { autocompletion, closeBrackets } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { python } from "@codemirror/lang-python";
import { sql } from "@codemirror/lang-sql";
import { bracketMatching, defaultHighlightStyle, indentOnInput, StreamLanguage, syntaxHighlighting } from "@codemirror/language";
import { javascript } from "@codemirror/legacy-modes/mode/javascript";
import { r } from "@codemirror/legacy-modes/mode/r";
import { Compartment, EditorState, Prec } from "@codemirror/state";
import { oneDark } from "@codemirror/theme-one-dark";
import { EditorView, highlightActiveLine, keymap, lineNumbers, placeholder as ph } from "@codemirror/view";
import { useEffect, useRef } from "react";
import { useIsDark } from "../lib/theme";

export type EditorLanguage = "r" | "python" | "sql" | "javascript" | "text";

function langExt(l: EditorLanguage) {
  if (l === "python") return python();
  if (l === "sql") return sql();
  if (l === "text") return [];
  if (l === "javascript") return StreamLanguage.define(javascript);
  return StreamLanguage.define(r);
}

const lightTheme = EditorView.theme({
  "&": { backgroundColor: "var(--panel)", color: "var(--text)" },
  ".cm-gutters": { backgroundColor: "var(--panel-2)", color: "var(--muted)", border: "none" },
  ".cm-activeLine": { backgroundColor: "rgba(79,70,229,0.05)" },
  ".cm-activeLineGutter": { backgroundColor: "rgba(79,70,229,0.08)" },
});

interface Props {
  value: string;
  onChange: (v: string) => void;
  language: EditorLanguage;
  onRun?: () => void;
  onSubmit?: () => void;
  minHeight?: number;
  readOnly?: boolean;
  label: string;
  placeholder?: string;
  /** Receives the editor view, for callers that insert text at the cursor. */
  viewRef?: { current: EditorView | null };
}

/** CodeMirror 6 editor. Ctrl/Cmd+Enter runs, Ctrl/Cmd+Shift+Enter submits. */
export function CodeEditor({ value, onChange, language, onRun, onSubmit, minHeight = 160, readOnly = false, label, placeholder, viewRef }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const handlers = useRef({ onChange, onRun, onSubmit });
  handlers.current = { onChange, onRun, onSubmit };
  const themeComp = useRef(new Compartment());
  const langComp = useRef(new Compartment());
  const dark = useIsDark();

  useEffect(() => {
    if (!host.current) return;
    const runKeys = Prec.highest(
      keymap.of([
        { key: "Mod-Shift-Enter", run: () => (handlers.current.onSubmit?.(), true) },
        { key: "Mod-Enter", run: () => (handlers.current.onRun?.(), true) },
      ]),
    );
    const state = EditorState.create({
      doc: value,
      extensions: [
        runKeys,
        lineNumbers(),
        history(),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        autocompletion(),
        highlightActiveLine(),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        langComp.current.of(langExt(language)),
        themeComp.current.of(dark ? oneDark : lightTheme),
        EditorState.readOnly.of(readOnly),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ "aria-label": label }),
        placeholder ? ph(placeholder) : [],
        EditorView.theme({ "&": { minHeight: `${minHeight}px` }, ".cm-scroller": { minHeight: `${minHeight}px` } }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) handlers.current.onChange(u.state.doc.toString());
        }),
      ],
    });
    view.current = new EditorView({ state, parent: host.current });
    if (viewRef) viewRef.current = view.current;
    return () => {
      view.current?.destroy();
      view.current = null;
      if (viewRef) viewRef.current = null;
    };
    // The editor is created once; value, theme and language updates are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly]);

  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) {
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
    }
  }, [value]);

  useEffect(() => {
    view.current?.dispatch({ effects: themeComp.current.reconfigure(dark ? oneDark : lightTheme) });
  }, [dark]);

  useEffect(() => {
    view.current?.dispatch({ effects: langComp.current.reconfigure(langExt(language)) });
  }, [language]);

  return <div ref={host} className="overflow-hidden rounded-lg border border-[var(--border)]" data-testid="code-editor" />;
}

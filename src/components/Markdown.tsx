import { marked } from "marked";
import { useMemo } from "react";

marked.setOptions({ gfm: true, breaks: false });

/** Renders trusted Markdown from content files. External links open in a new tab. */
export function Markdown({ text, className = "" }: { text: string; className?: string }) {
  const html = useMemo(() => {
    const out = marked.parse(text ?? "", { async: false }) as string;
    return out.replace(/<a href="(https?:[^"]+)"/g, '<a target="_blank" rel="noreferrer" href="$1"');
  }, [text]);
  return <div className={`prose-dojo ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function InlineMarkdown({ text }: { text: string }) {
  const html = useMemo(() => marked.parseInline(text ?? "", { async: false }) as string, [text]);
  return <span className="prose-dojo" dangerouslySetInnerHTML={{ __html: html }} />;
}

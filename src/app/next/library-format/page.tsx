import type { Metadata } from "next";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Fragment, type ReactNode } from "react";
import "@fontsource-variable/instrument-sans";
import "@/ui/tokens.css";
import "@/ui/components.css";

export const metadata: Metadata = {
  title: "Elevé | The career library format",
  robots: { index: false },
};

/* docs/LIBRARY-FORMAT.md, rendered at build time so the guide has one source. Handles the markdown that file uses. */

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)]+)\)/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    const k = out.length;
    if (m[1]) out.push(<code key={k}>{m[1]}</code>);
    else if (m[2]) out.push(<strong key={k}>{m[2]}</strong>);
    else if (m[3]) out.push(<em key={k}>{m[3]}</em>);
    else out.push(<a key={k} href={m[5]}>{m[4]}</a>);
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function render(md: string): ReactNode[] {
  const lines = md.split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    const k = out.length;
    if (!l.trim()) {
      i++;
    } else if (l.startsWith("```")) {
      const body: string[] = [];
      for (i++; i < lines.length && !lines[i].startsWith("```"); i++) body.push(lines[i]);
      i++;
      out.push(
        <pre key={k} className="guide__code" tabIndex={0}>
          <code>{body.join("\n")}</code>
        </pre>,
      );
    } else if (/^#{1,3} /.test(l)) {
      const level = l.indexOf(" ");
      const text = inline(l.slice(level + 1));
      out.push(level === 1 ? <h1 key={k}>{text}</h1> : level === 2 ? <h2 key={k}>{text}</h2> : <h3 key={k}>{text}</h3>);
      i++;
    } else if (l.startsWith("|")) {
      const rows: string[][] = [];
      for (; i < lines.length && lines[i].startsWith("|"); i++) rows.push(lines[i].split("|").slice(1, -1).map((c) => c.trim()));
      const [head, , ...body] = rows;
      out.push(
        <div key={k} className="guide__table" tabIndex={0} role="region" aria-label="Sections">
          <table>
            <thead>
              <tr>{head.map((c, j) => <th key={j}>{inline(c)}</th>)}</tr>
            </thead>
            <tbody>
              {body.map((r, ri) => (
                <tr key={ri}>{r.map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else if (/^(- |\d+\. )/.test(l)) {
      const ordered = /^\d/.test(l);
      const items: string[] = [];
      for (; i < lines.length && /^(- |\d+\. )/.test(lines[i]); i++) items.push(lines[i].replace(/^(- |\d+\. )/, ""));
      const lis = items.map((t, j) => <li key={j}>{inline(t)}</li>);
      out.push(ordered ? <ol key={k}>{lis}</ol> : <ul key={k} className="list-dot">{lis}</ul>);
    } else {
      const para: string[] = [];
      for (; i < lines.length && lines[i].trim() && !/^(```|#|\||- |\d+\. )/.test(lines[i]); i++) para.push(lines[i]);
      out.push(<p key={k}>{inline(para.join(" "))}</p>);
    }
  }
  return out;
}

export default function LibraryFormatPage() {
  const md = readFileSync(join(process.cwd(), "docs", "LIBRARY-FORMAT.md"), "utf8");
  return (
    <div data-theme="night-shift" className="ev">
      <header className="bar">
        <div className="container bar__in">
          <a className="wordmark" href="/next/">
            Elevé
          </a>
        </div>
      </header>
      <main className="container guide">
        <Fragment>{render(md)}</Fragment>
      </main>
    </div>
  );
}

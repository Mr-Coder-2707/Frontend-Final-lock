import { Fragment, type ReactNode } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

function renderInline(value: string, keyPrefix: string): ReactNode[] {
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*|_[^_\n]+_|~~[^~]+~~|\[[^\]]+\]\([^)]+\))/g;
  const output: ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = pattern.exec(value))) {
    if (match.index > cursor) output.push(<bdi key={`${keyPrefix}-text-${index++}`} dir="auto">{value.slice(cursor, match.index)}</bdi>);
    const token = match[0];
    const key = `${keyPrefix}-${index++}`;
    if (token.startsWith("`")) output.push(<code key={key} dir="ltr" className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]">{token.slice(1, -1)}</code>);
    else if (token.startsWith("**") || token.startsWith("__")) output.push(<strong key={key} className="font-semibold">{token.slice(2, -2)}</strong>);
    else if (token.startsWith("~~")) output.push(<del key={key}>{token.slice(2, -2)}</del>);
    else if (token.startsWith("*") || token.startsWith("_")) output.push(<em key={key}>{token.slice(1, -1)}</em>);
    else {
      const link = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (link) {
        const safeHref = /^(https?:|mailto:)/i.test(link[2]) ? link[2] : "#";
        output.push(<a key={key} dir="auto" href={safeHref} target={safeHref === "#" ? undefined : "_blank"} rel="noreferrer" className="text-emerald-700 underline underline-offset-2 hover:text-emerald-900 dark:text-emerald-300">{link[1]}</a>);
      } else output.push(<bdi key={key} dir="auto">{token}</bdi>);
    }
    cursor = match.index + token.length;
  }
  if (cursor < value.length) output.push(<bdi key={`${keyPrefix}-tail`} dir="auto">{value.slice(cursor)}</bdi>);
  return output;
}

function cells(line: string): string[] {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

function isTableDivider(line: string): boolean {
  const values = cells(line);
  return values.length > 0 && values.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function isBlockStart(lines: string[], index: number): boolean {
  const line = lines[index] ?? "";
  return /^\s*(```|#{1,4}\s|>\s?|[-*+]\s|\d+[.)]\s)/.test(line) ||
    (index + 1 < lines.length && line.includes("|") && isTableDivider(lines[index + 1] ?? ""));
}

function highlightCode(code: string, language: string): ReactNode[] {
  const supported = /^(js|jsx|ts|tsx|json|css|bash|sh|python|py|sql)$/i.test(language);
  if (!supported) return [code];
  const tokens = code.split(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\/[^\n]*|#[^\n]*|\b(?:const|let|var|function|return|if|else|for|while|class|new|import|from|export|default|async|await|true|false|null|def|print|select|from|where|and|or)\b|\b\d+(?:\.\d+)?\b)/gi);
  return tokens.map((token, index) => {
    let kind = "";
    if (/^(?:"|'|`)/.test(token)) kind = "text-amber-300";
    else if (/^(?:\/\/|#)/.test(token)) kind = "text-slate-400 italic";
    else if (/^(?:const|let|var|function|return|if|else|for|while|class|new|import|from|export|default|async|await|def|select|where|and|or)$/i.test(token)) kind = "text-sky-300";
    else if (/^(?:true|false|null)$/i.test(token)) kind = "text-violet-300";
    else if (/^\d/.test(token)) kind = "text-orange-300";
    return kind ? <span key={index} className={kind}>{token}</span> : token;
  });
}

export function AiMessageContent({ content }: { content: string }) {
  const firstStrong = content.match(/[A-Za-z\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/)?.[0];
  const direction = firstStrong && /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/.test(firstStrong) ? "rtl" : "ltr";
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let index = 0;
  let blockKey = 0;
  while (index < lines.length) {
    const line = lines[index] ?? "";
    const key = `block-${blockKey++}`;
    if (!line.trim()) { index += 1; continue; }

    if (/^\s*```/.test(line)) {
      const language = line.trim().slice(3).trim();
      index += 1;
      const code: string[] = [];
      while (index < lines.length && !/^\s*```/.test(lines[index] ?? "")) code.push(lines[index++] ?? "");
      const source = code.join("\n");
      const closed = index < lines.length;
      if (closed) index += 1;
      if (language === "carbona-data" && closed) {
        let visual: unknown = null;
        let valid = true;
        try {
          visual = JSON.parse(source) as unknown;
        } catch { valid = false; }
        if (valid) blocks.push(<VisualBlock key={key} value={visual} />);
        else blocks.push(<pre key={key} className="my-3 max-w-full overflow-x-auto rounded-xl bg-muted p-3 text-xs"><code>{source}</code></pre>);
      } else blocks.push(<pre key={key} className="my-3 max-w-full overflow-x-auto rounded-xl bg-forest-950 p-3 text-xs leading-relaxed text-[#f9f5ec] dark:border dark:border-border"><code data-language={language || undefined} className="font-mono">{highlightCode(source, language)}</code></pre>);
      continue;
    }

    const heading = line.match(/^\s*(#{1,4})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const level = heading[1].length;
      const styles = ["", "mt-4 text-2xl font-bold", "mt-3 text-xl font-bold", "mt-3 text-lg font-semibold", "mt-2 text-base font-semibold"];
      const className = styles[level];
      const children = renderInline(heading[2], key);
      blocks.push(level === 1 ? <h1 key={key} className={className}>{children}</h1> : level === 2 ? <h2 key={key} className={className}>{children}</h2> : level === 3 ? <h3 key={key} className={className}>{children}</h3> : <h4 key={key} className={className}>{children}</h4>);
      index += 1;
      continue;
    }

    if (index + 1 < lines.length && line.includes("|") && isTableDivider(lines[index + 1] ?? "")) {
      const headers = cells(line);
      const alignments = cells(lines[index + 1] ?? "").map((item) => item.startsWith(":") && item.endsWith(":") ? "center" : item.endsWith(":") ? "right" : "left");
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length && (lines[index] ?? "").includes("|")) rows.push(cells(lines[index++] ?? ""));
      blocks.push(<div key={key} className="my-3 max-w-full overflow-x-auto rounded-xl border"><table dir={direction} className="w-full min-w-max border-collapse text-start text-xs sm:text-sm"><thead className="bg-muted/70"><tr>{headers.map((cell, i) => <th key={i} style={{ textAlign: alignments[i] as "left" | "center" | "right" }} className="border-b px-3 py-2 font-semibold">{renderInline(cell, `${key}-head-${i}`)}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={rowIndex} className="odd:bg-background even:bg-muted/30">{headers.map((_, cellIndex) => <td key={cellIndex} style={{ textAlign: alignments[cellIndex] as "left" | "center" | "right" }} className="border-b px-3 py-2 tabular-nums last:border-b-0">{renderInline(row[cellIndex] ?? "", `${key}-${rowIndex}-${cellIndex}`)}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }

    if (/^\s*>/.test(line)) {
      const quote: string[] = [];
      while (index < lines.length && /^\s*>/.test(lines[index] ?? "")) quote.push((lines[index++] ?? "").replace(/^\s*>\s?/, ""));
      blocks.push(<blockquote key={key} className="my-2 border-s-2 border-emerald-600 ps-3 text-muted-foreground">{quote.map((part, i) => <p key={i}>{renderInline(part, `${key}-${i}`)}</p>)}</blockquote>);
      continue;
    }

    const listMatch = line.match(/^\s*(?:([-*+])|(\d+)[.)])\s+(.*)$/);
    if (listMatch) {
      const ordered = Boolean(listMatch[2]);
      const items: string[] = [];
      while (index < lines.length) {
        const item = (lines[index] ?? "").match(/^\s*(?:([-*+])|(\d+)[.)])\s+(.*)$/);
        if (!item || Boolean(item[2]) !== ordered) break;
        items.push(item[3] ?? "");
        index += 1;
      }
      const listClass = ordered ? "my-2 list-decimal space-y-1 ps-6" : "my-2 list-disc space-y-1 ps-6";
      const children = items.map((item, i) => <li key={i}>{renderInline(item, `${key}-${i}`)}</li>);
      blocks.push(ordered ? <ol key={key} className={listClass}>{children}</ol> : <ul key={key} className={listClass}>{children}</ul>);
      continue;
    }

    const paragraph: string[] = [line];
    index += 1;
    while (index < lines.length && lines[index]?.trim() && !isBlockStart(lines, index)) paragraph.push(lines[index++] ?? "");
    blocks.push(<p key={key} className="my-2 leading-7">{paragraph.map((part, i) => <Fragment key={i}>{i > 0 && <br />}{renderInline(part, `${key}-${i}`)}</Fragment>)}</p>);
  }
  return <div dir={direction} lang={direction === "rtl" ? "ar" : "en"} className="min-w-0 break-words text-start [unicode-bidi:plaintext] [&>:first-child]:mt-0 [&>:last-child]:mb-0">{blocks}</div>;
}

const chartColors = ["#16845b", "#83b735", "#e7a72f", "#4388a8", "#8d6db1"];
function VisualBlock({ value }: { value: unknown }) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const block = value as Record<string, unknown>;
  if (block.type === "kpis" && Array.isArray(block.items) && block.items.length > 0 && block.items.length <= 8) {
    const items = block.items.filter((item): item is {label:string;value:string;detail?:string} => !!item && typeof item === "object" && typeof (item as Record<string, unknown>).label === "string" && typeof (item as Record<string, unknown>).value === "string" && ((item as Record<string, unknown>).detail === undefined || typeof (item as Record<string, unknown>).detail === "string"));
    if (!items.length) return null;
    return <section className="my-3 grid grid-cols-1 gap-2 sm:grid-cols-2" aria-label="Key metrics">{items.map((item, i) => <article key={`${item.label}-${i}`} className="rounded-xl border bg-background p-3"><p className="text-xs text-muted-foreground">{item.label}</p><p className="mt-1 text-xl font-semibold tabular-nums">{item.value}</p>{item.detail && <p className="mt-1 text-xs text-muted-foreground">{item.detail}</p>}</article>)}</section>;
  }
  const chartTypes = ["bar", "line", "area", "pie", "donut"];
  if (block.type !== "chart" || !chartTypes.includes(String(block.chartType)) || typeof block.xKey !== "string" || !Array.isArray(block.data) || block.data.length < 1 || block.data.length > 60 || !Array.isArray(block.series) || block.series.length < 1 || block.series.length > 5) return null;
  const series = block.series.filter((item): item is {key:string;label:string} => !!item && typeof item === "object" && typeof (item as Record<string, unknown>).key === "string" && typeof (item as Record<string, unknown>).label === "string");
  const data = block.data.filter((row): row is Record<string, unknown> => !!row && typeof row === "object" && !Array.isArray(row) && typeof (row as Record<string, unknown>)[block.xKey as string] === "string" && series.every((s) => typeof (row as Record<string, unknown>)[s.key] === "number" && Number.isFinite((row as Record<string, number>)[s.key])));
  if (!series.length || !data.length) return null;
  const type = String(block.chartType);
  return <figure className="my-3 rounded-xl border bg-background p-3"><figcaption className="mb-2 text-sm font-semibold">{typeof block.title === "string" ? block.title : "Data visualization"}</figcaption><div className="h-56 w-full" dir="ltr"><ResponsiveContainer width="100%" height="100%">{type === "pie" || type === "donut" ? <PieChart><Tooltip /><Pie data={data} dataKey={series[0]!.key} nameKey={block.xKey} innerRadius={type === "donut" ? "48%" : 0} outerRadius="78%" paddingAngle={2}>{data.map((_, i) => <Cell key={i} fill={chartColors[i % chartColors.length]} />)}</Pie></PieChart> : type === "bar" ? <BarChart data={data}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey={block.xKey} tick={{fontSize:10}} /><YAxis tick={{fontSize:10}} /><Tooltip /><Bar dataKey={series[0]!.key} name={series[0]!.label} fill={chartColors[0]} radius={[4,4,0,0]} />{series.slice(1).map((s,i) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={chartColors[(i+1)%chartColors.length]} radius={[4,4,0,0]} />)}</BarChart> : type === "line" ? <LineChart data={data}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey={block.xKey} tick={{fontSize:10}} /><YAxis tick={{fontSize:10}} /><Tooltip />{series.map((s,i) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={chartColors[i%chartColors.length]} dot={false} />)}</LineChart> : <AreaChart data={data}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey={block.xKey} tick={{fontSize:10}} /><YAxis tick={{fontSize:10}} /><Tooltip />{series.map((s,i) => <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={chartColors[i%chartColors.length]} fill={chartColors[i%chartColors.length]} fillOpacity={0.2} />)}</AreaChart>}</ResponsiveContainer></div></figure>;
}

/**
 * Renders docs/Project-Report.md into docs/Project-Report.html with print CSS.
 *
 * The PDF is produced from the HTML by headless Chrome:
 *   npm run report:pdf
 *
 * Run with:  npm run report
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { marked } from 'marked';

const SOURCE = 'docs/Project-Report.md';
const TARGET = 'docs/Project-Report.html';

marked.setOptions({ gfm: true, breaks: false });

const markdown = readFileSync(SOURCE, 'utf8');

/** GitHub-style heading slug, used for the table-of-contents links. */
function slugify(text) {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z]+;/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
}

// marked renders headings without ids; add them so the Contents links work.
const body = marked
  .parse(markdown)
  .replace(/<h([12])>([\s\S]*?)<\/h\1>/g, (match, level, content) => `<h${level} id="${slugify(content)}">${content}</h${level}>`);

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Photo Gallery System (P11) — SWEG5107 Project Report</title>
<style>
  @page { size: A4; margin: 14mm 13mm 15mm 13mm; }
  * { box-sizing: border-box; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body {
    margin: 0; background: #ffffff; color: #1e293b;
    font-family: "Segoe UI", "Helvetica Neue", Arial, sans-serif;
    font-size: 9.6pt; line-height: 1.41;
    -webkit-font-smoothing: antialiased;
  }
  main { max-width: 190mm; margin: 0 auto; padding: 0; }
  @media screen {
    body { background: #eef2f7; padding: 24px 0 60px; }
    main { background: #fff; padding: 18mm 16mm; box-shadow: 0 4px 24px rgba(15, 23, 42, .12); }
  }

  /* ---------- cover ---------- */
  .cover { border-top: 7px solid #1d4ed8; padding: 16pt 0 0; margin-bottom: 12pt; }
  .cover-uni { margin: 0; font-size: 12.5pt; font-weight: 700; color: #0f172a; line-height: 1.35; }
  .cover-uni span { font-weight: 400; color: #475569; font-size: 10pt; }
  .cover-course { margin: 36pt 0 0; font-size: 9pt; letter-spacing: .09em; text-transform: uppercase; color: #1d4ed8; font-weight: 700; }
  h1.cover-title { font-size: 34pt; line-height: 1.05; border: none; margin: 5pt 0 4pt; padding: 0; break-before: avoid; page-break-before: avoid; color: #0f172a; letter-spacing: -.015em; }
  .cover-subtitle { margin: 0 0 20pt; font-size: 11.5pt; color: #475569; max-width: 150mm; line-height: 1.4; }
  table.cover-meta { width: 100%; margin: 0 0 16pt; font-size: 9.4pt; border-collapse: collapse; }
  table.cover-meta th { width: 27mm; text-align: left; background: transparent; border: none; border-bottom: 0.6pt solid #dbe3ec; color: #475569; font-weight: 600; padding: 4.5pt 0; }
  table.cover-meta td { border: none; border-bottom: 0.6pt solid #dbe3ec; padding: 4.5pt 0; color: #0f172a; }
  .cover-note { font-size: 8.8pt; color: #475569; background: #f1f5f9; padding: 8pt 10pt; border-left: 3px solid #1d4ed8; margin: 0; text-align: left; }

  /* ---------- headings ---------- */
  h1 { font-size: 17pt; line-height: 1.2; color: #0f172a; border-bottom: 2px solid #1d4ed8; padding-bottom: 4pt; margin: 20pt 0 11pt; break-before: auto; break-after: avoid; }
  .pagebreak { break-after: page; page-break-after: always; height: 0; margin: 0; padding: 0; }
  h2 { font-size: 12.3pt; color: #1d4ed8; margin: 13pt 0 4.5pt; break-after: avoid; }
  h3 { font-size: 10.4pt; color: #0f172a; margin: 10pt 0 2.5pt; break-after: avoid; }
  p { margin: 0 0 5.5pt; text-align: justify; hyphens: auto; }
  h2 + p, h3 + p { margin-top: 1pt; }
  strong { color: #0f172a; }
  hr { display: none; }
  a { color: #1d4ed8; text-decoration: none; }

  ul, ol { margin: 0 0 6pt; padding-left: 15pt; }
  li { margin-bottom: 2.2pt; }
  code { font-family: "Cascadia Mono", Consolas, "SFMono-Regular", monospace; font-size: 8.3pt; background: #f1f5f9; color: #0f172a; padding: 0.5pt 2.5pt; border-radius: 3px; word-break: break-word; }

  /* ---------- tables ---------- */
  table { width: 100%; border-collapse: collapse; font-size: 8.3pt; line-height: 1.32; margin: 3pt 0 9pt; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  th { background: #e8f1fb; color: #0f172a; text-align: left; font-weight: 700; padding: 4pt 5pt; border-bottom: 1pt solid #94a3b8; vertical-align: bottom; }
  td { padding: 3.4pt 5pt; border-bottom: 0.6pt solid #dbe3ec; vertical-align: top; }
  tbody tr:nth-child(even) td { background: #f8fafc; }
  table code { font-size: 7.8pt; background: #eef2f7; }

  /* ---------- figures ---------- */
  figure { margin: 7pt 0 10pt; break-inside: avoid; page-break-inside: avoid; text-align: center; }
  figure img { max-width: 100%; height: auto; }
  figcaption { font-size: 8.4pt; color: #475569; margin-top: 4pt; text-align: left; line-height: 1.4; }
  figcaption b { color: #0f172a; }
  figure.figure-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10pt; align-items: end; }
  figure.figure-grid img { width: 100%; }

  /* ---------- contents ---------- */
  h2#contents { margin-top: 4pt; }
  h2#contents + ol { font-size: 10pt; }
  h2#contents + ol li { margin-bottom: 3pt; }
  h1#references + ol { font-size: 8.9pt; line-height: 1.34; }
</style>
</head>
<body>
<main>
${body}
</main>
</body>
</html>
`;

writeFileSync(TARGET, html, 'utf8');
console.log(`wrote ${TARGET} (${(html.length / 1024).toFixed(1)} KB) from ${SOURCE}`);

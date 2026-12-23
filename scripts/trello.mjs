/**
 * Renders the Trello board export used as a course tool output.
 *
 *   docs/tools/trello/board.json  (source of truth, edited by hand)
 *   docs/tools/trello/board.html  (visual board, self-contained, printable)
 *   docs/tools/trello/board.csv   (one row per card, for the report appendix)
 *
 * The board reflects the real delivery plan: three sprints, four lists
 * (To do / Doing / Review / Done), every card owned by one team member.
 *
 * Run with:  node scripts/trello.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';

const DATA = 'docs/tools/trello/board.json';
const board = JSON.parse(readFileSync(DATA, 'utf8'));

const LIST_META = {
  'To do': { color: '#64748b', bg: '#f1f5f9' },
  Doing: { color: '#2563eb', bg: '#eff6ff' },
  Review: { color: '#b45309', bg: '#fff7ed' },
  Done: { color: '#15803d', bg: '#f0fdf4' },
};

const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const percent = (done, total) => (total === 0 ? 0 : Math.round((done / total) * 100));

const sprintCards = (id) => board.cards.filter((c) => c.sprint === id);
const sprintDone = (id) => sprintCards(id).filter((c) => c.list === 'Done').length;

const totalCards = board.cards.length;
const doneCards = board.cards.filter((c) => c.list === 'Done').length;
const totalChecks = board.cards.reduce((sum, c) => sum + c.checklist[1], 0);
const doneChecks = board.cards.reduce((sum, c) => sum + c.checklist[0], 0);

function initials(member) {
  return member;
}

function cardHtml(card) {
  const labels = card.labels
    .map((label) => `<span class="label" style="--label:${board.labels[label] ?? '#64748b'}">${esc(label)}</span>`)
    .join('');
  const [done, total] = card.checklist;
  const check =
    total > 0
      ? `<span class="check ${done === total ? 'check--done' : ''}" title="Checklist">${done === total ? '✓' : '◔'} ${done}/${total}</span>`
      : '';
  const accent = board.labels[card.labels[0]] ?? '#94a3b8';
  return `<article class="card" data-sprint="${card.sprint}" data-list="${esc(card.list)}" style="--accent:${accent}">
    <div class="labels">${labels}</div>
    <h3>${esc(card.title)}</h3>
    <p class="desc">${esc(card.description)}</p>
    <div class="card-foot">
      <span class="avatar" title="${esc(board.members[card.owner]?.name)} — ${esc(board.members[card.owner]?.components)}">${initials(card.owner)}</span>
      <span class="owner">${esc(board.members[card.owner]?.name ?? card.owner)}</span>
      <span class="spacer"></span>
      ${check}
      <span class="due" title="Due date">${esc(card.due.slice(5))}</span>
    </div>
  </article>`;
}

const columns = board.lists
  .map((list) => {
    const cards = board.cards.filter((c) => c.list === list);
    const meta = LIST_META[list];
    return `<section class="column" data-list="${esc(list)}">
      <header class="column-head" style="--list-color:${meta.color};--list-bg:${meta.bg}">
        <span class="dot"></span>
        <h2>${esc(list)}</h2>
        <span class="count">${cards.length}</span>
      </header>
      <div class="cards">${cards.map(cardHtml).join('\n')}</div>
    </section>`;
  })
  .join('\n');

const sprintTiles = board.sprints
  .map((sprint) => {
    const cards = sprintCards(sprint.id);
    const done = sprintDone(sprint.id);
    return `<div class="sprint">
      <div class="sprint-top"><span class="sprint-id">Sprint ${sprint.id}</span><span class="sprint-dates">${esc(sprint.dates)}</span></div>
      <h3>${esc(sprint.name.replace(/^Sprint \d+ — /, ''))}</h3>
      <p>${esc(sprint.goal)}</p>
      <div class="bar"><span style="width:${percent(done, cards.length)}%"></span></div>
      <div class="sprint-foot"><span>${done}/${cards.length} cards done</span><span>${percent(done, cards.length)}%</span></div>
    </div>`;
  })
  .join('\n');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Trello board — Photo Gallery System (P11)</title>
<style>
  :root {
    color-scheme: light;
    --ink: #0f172a; --muted: #475569; --faint: #94a3b8; --line: #e2e8f0;
    --blue: #1d4ed8; --bg: #f6f8fb;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; background: var(--bg); color: var(--ink);
    font-family: "Segoe UI", Inter, "Helvetica Neue", Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .wrap { max-width: 1500px; margin: 0 auto; padding: 28px 28px 60px; }
  .eyebrow { font-size: 11px; letter-spacing: .12em; text-transform: uppercase; color: var(--faint); font-weight: 700; }
  h1 { font-size: 28px; margin: 6px 0 8px; letter-spacing: -.01em; }
  .sub { color: var(--muted); font-size: 14px; margin: 0 0 18px; max-width: 860px; line-height: 1.55; }
  .meta { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 22px; }
  .chip { background: #fff; border: 1px solid var(--line); border-radius: 999px; padding: 5px 11px; font-size: 12px; color: var(--muted); }
  .chip b { color: var(--ink); }
  .filter { display: flex; gap: 6px; align-items: center; margin: 0 0 18px; flex-wrap: wrap; }
  .filter span { font-size: 12px; color: var(--faint); margin-right: 4px; }
  .filter button {
    border: 1px solid var(--line); background: #fff; color: var(--muted);
    padding: 6px 12px; border-radius: 8px; font: inherit; font-size: 12.5px; cursor: pointer;
  }
  .filter button[aria-pressed="true"] { background: var(--ink); border-color: var(--ink); color: #fff; }
  .sprints { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 24px; }
  .sprint { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; }
  .sprint-top { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
  .sprint-id { font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--blue); }
  .sprint-dates { font-size: 11px; color: var(--faint); }
  .sprint h3 { font-size: 13.5px; margin: 6px 0 4px; }
  .sprint p { font-size: 12px; color: var(--muted); margin: 0 0 12px; line-height: 1.45; min-height: 34px; }
  .bar { height: 6px; background: #eef2f7; border-radius: 999px; overflow: hidden; }
  .bar span { display: block; height: 100%; background: #15803d; border-radius: 999px; }
  .sprint-foot { display: flex; justify-content: space-between; font-size: 11px; color: var(--faint); margin-top: 6px; }
  .board { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; align-items: start; }
  .column { background: #eef2f7; border-radius: 14px; padding: 10px; min-height: 280px; }
  .column-head { display: flex; align-items: center; gap: 8px; padding: 6px 8px 10px; background: transparent; }
  .column-head .dot { width: 9px; height: 9px; border-radius: 3px; background: var(--list-color); }
  .column-head h2 { font-size: 13px; margin: 0; letter-spacing: .01em; }
  .column-head .count { margin-left: auto; background: #fff; color: var(--muted); font-size: 11px; font-weight: 700; border-radius: 999px; padding: 2px 8px; }
  .cards { display: flex; flex-direction: column; gap: 9px; }
  .card {
    background: #fff; border: 1px solid #e6ebf2; border-left: 3px solid var(--accent);
    border-radius: 9px; padding: 10px 11px 9px; box-shadow: 0 1px 1px rgba(15,23,42,.04);
  }
  .labels { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 6px; }
  .label { font-size: 9.5px; font-weight: 700; letter-spacing: .03em; text-transform: uppercase; color: #fff; background: var(--label); padding: 2px 6px; border-radius: 4px; opacity: .92; }
  .card h3 { font-size: 13px; margin: 0 0 5px; line-height: 1.32; }
  .desc { font-size: 11.5px; color: var(--muted); line-height: 1.45; margin: 0 0 9px; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .card-foot { display: flex; align-items: center; gap: 6px; font-size: 10.5px; color: var(--faint); }
  .avatar { width: 20px; height: 20px; border-radius: 50%; background: #0f172a; color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 9.5px; font-weight: 700; letter-spacing: -.02em; }
  .owner { color: var(--muted); font-size: 10.5px; }
  .spacer { flex: 1; }
  .check { font-variant-numeric: tabular-nums; color: var(--muted); }
  .check--done { color: #15803d; font-weight: 700; }
  .due { font-variant-numeric: tabular-nums; }
  .card[hidden] { display: none; }
  .legend { margin-top: 22px; display: flex; flex-wrap: wrap; gap: 10px 16px; font-size: 11.5px; color: var(--muted); }
  .legend span { display: inline-flex; align-items: center; gap: 5px; }
  .swatch { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
  footer { margin-top: 30px; border-top: 1px solid var(--line); padding-top: 14px; display: flex; justify-content: space-between; gap: 16px; flex-wrap: wrap; font-size: 11.5px; color: var(--faint); }
  @media (max-width: 1150px) { .board { grid-template-columns: repeat(2, minmax(0, 1fr)); } .sprints { grid-template-columns: 1fr; } }
  @media (max-width: 640px) { .board { grid-template-columns: 1fr; } .wrap { padding: 18px; } }
  @media print {
    body { background: #fff; }
    .wrap { max-width: none; padding: 0; }
    .filter { display: none; }
    .board { grid-template-columns: repeat(4, 1fr); gap: 8px; }
    .column { background: #fff; border: 1px solid var(--line); break-inside: avoid; }
    .card { break-inside: avoid; box-shadow: none; }
    @page { size: A3 landscape; margin: 10mm; }
  }
</style>
</head>
<body>
<div class="wrap">
  <div class="eyebrow">Trello board export · SWEG5107 · P11 · exported ${esc(board.exported)}</div>
  <h1>${esc(board.board)}</h1>
  <p class="sub">${esc(board.team)}. Visual board used for planning, documents and meetings across three sprints. Cards are owned by one member each; the board state is the state at submission time.</p>
  <div class="meta">
    <span class="chip"><b>${board.cards.length}</b> cards</span>
    <span class="chip"><b>${doneCards}</b> done · <b>${doneChecks}/${totalChecks}</b> checklist items</span>
    <span class="chip"><b>3</b> sprints</span>
    <span class="chip"><b>5</b> members · 1 component owner each</span>
    <span class="chip">Deadline <b>${esc(board.deadline)}</b></span>
  </div>

  <div class="filter" role="group" aria-label="Filter by sprint">
    <span>Show</span>
    <button data-sprint="all" aria-pressed="true">All sprints</button>
    ${board.sprints.map((s) => `<button data-sprint="${s.id}" aria-pressed="false">Sprint ${s.id}</button>`).join('')}
  </div>

  <div class="sprints">${sprintTiles}</div>

  <div class="board">${columns}</div>

  <div class="legend">
    ${Object.entries(board.labels)
      .map(([name, color]) => `<span><i class="swatch" style="background:${color}"></i>${esc(name)}</span>`)
      .join('')}
  </div>

  <footer>
    <span>Source: <code>docs/tools/trello/board.json</code> · CSV: <code>board.csv</code> · regenerate with <code>node scripts/trello.mjs</code></span>
    <span>Photo Gallery System · SWEG5107 · 2026</span>
  </footer>
</div>

<script>
  const buttons = [...document.querySelectorAll('.filter button')];
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const wanted = button.dataset.sprint;
      for (const b of buttons) b.setAttribute('aria-pressed', String(b === button));
      for (const card of document.querySelectorAll('.card')) {
        card.hidden = wanted !== 'all' && card.dataset.sprint !== wanted;
      }
    });
  }
</script>
</body>
</html>
`;

writeFileSync('docs/tools/trello/board.html', html, 'utf8');

const csvEscape = (value) => {
  const s = String(value ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const header = ['List', 'Card', 'Sprint', 'Owner', 'Owner name', 'Labels', 'Due', 'Checklist', 'Description'];
const rows = board.cards.map((card) => [
  card.list,
  card.title,
  `Sprint ${card.sprint}`,
  card.owner,
  board.members[card.owner]?.name ?? '',
  card.labels.join(' '),
  card.due,
  `${card.checklist[0]}/${card.checklist[1]}`,
  card.description,
]);
const csv = [header, ...rows].map((row) => row.map(csvEscape).join(',')).join('\n') + '\n';
writeFileSync('docs/tools/trello/board.csv', csv, 'utf8');

console.log(`board: ${totalCards} cards (${doneCards} done, ${doneChecks}/${totalChecks} checklist items)`);
console.log('wrote docs/tools/trello/board.html');
console.log('wrote docs/tools/trello/board.csv');

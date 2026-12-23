/**
 * Tiny diagram toolkit used to generate the Photo Gallery System design
 * diagrams. One declarative model (rectangles, text, connectors) is rendered
 * twice:
 *
 *   - SVG  : crisp figures for the report, README and slides
 *   - .drawio : editable diagrams that open in diagrams.net / draw.io
 *
 * Keeping both outputs on the same coordinates means the figure in the report
 * and the editable source never drift apart.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

export const PALETTE = {
  ink: '#0f172a',
  muted: '#475569',
  faint: '#94a3b8',
  line: '#334155',
  componentFill: '#e8f1fb',
  componentStroke: '#2b5f8f',
  albumFill: '#e6f4f1',
  albumStroke: '#0f766e',
  reusedFill: '#fff3dd',
  reusedStroke: '#b45309',
  storeFill: '#e7f6ec',
  storeStroke: '#2f7d4f',
  infraFill: '#eef2f7',
  infraStroke: '#475569',
  eventFill: '#f1eafe',
  eventStroke: '#6d28d9',
  webFill: '#e0edff',
  webStroke: '#1d4ed8',
  actorFill: '#ffffff',
  actorStroke: '#0f172a',
  danger: '#b91c1c',
  white: '#ffffff',
};

export function createDiagram(id, title, width, height, background = '#ffffff') {
  return { id, title, width, height, background, shapes: [], lines: [] };
}

let uid = 0;
export function nextId(prefix = 's') {
  uid += 1;
  return `${prefix}${uid}`;
}

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ---------------------------------------------------------------------------
// Shape builders
// ---------------------------------------------------------------------------

/** Generic box. `lines`: [{ text, size, bold, italic, color }] stacked vertically. */
export function box(d, x, y, w, h, lines, opts = {}) {
  const shape = {
    id: opts.id ?? nextId(),
    type: opts.type ?? 'rect',
    x,
    y,
    w,
    h,
    lines: [...(opts.kicker ? normalizeLines(opts.kicker) : []), ...normalizeLines(lines)],
    fill: opts.fill ?? PALETTE.white,
    stroke: opts.stroke ?? PALETTE.line,
    strokeWidth: opts.strokeWidth ?? 1.6,
    rx: opts.rx ?? 10,
    dash: opts.dash ?? '',
    align: opts.align ?? 'center',
    padding: opts.padding ?? 10,
    opacity: opts.opacity ?? 1,
    rotation: opts.rotation ?? 0,
    z: opts.z ?? 1,
    fontSize: opts.fontSize,
    bold: opts.bold,
    color: opts.color,
  };
  d.shapes.push(shape);
  return shape;
}

export function text(d, x, y, value, opts = {}) {
  const source = Array.isArray(value)
    ? value
    : [{ text: value, size: opts.size, bold: opts.bold, italic: opts.italic, color: opts.color }];
  const lines = normalizeLines(source);
  const w = opts.w ?? Math.max(20, longestLine(lines) * 0.58 * (opts.size ?? 12) + 8);
  const h = opts.h ?? lines.length * ((opts.size ?? 12) * 1.3) + 4;
  const shape = {
    id: opts.id ?? nextId('t'),
    type: 'text',
    x: opts.align === 'center' ? x - w / 2 : opts.align === 'right' ? x - w : x,
    y: y - h / 2,
    w,
    h,
    lines,
    fill: 'none',
    stroke: 'none',
    strokeWidth: 0,
    rx: 0,
    dash: '',
    align: opts.align ?? 'left',
    padding: 0,
    opacity: 1,
    rotation: 0,
    z: opts.z ?? 2,
    raw: true,
    bg: opts.bg ?? false,
  };
  d.shapes.push(shape);
  return shape;
}

/** Lollipop (provided interface): a circle with a stem drawn separately. */
export function ball(d, cx, cy, r = 8, color = PALETTE.line) {
  return box(d, cx - r, cy - r, r * 2, r * 2, [], {
    type: 'ellipse',
    fill: PALETTE.white,
    stroke: color,
    strokeWidth: 2,
  });
}

/** Socket (required interface): half circle opening towards the consumer. */
export function socket(d, cx, cy, thetaDeg, r = 12, color = PALETTE.line) {
  return box(d, cx - r, cy - r, r * 2, r * 2, [], {
    type: 'socket',
    fill: 'none',
    stroke: color,
    strokeWidth: 2,
    theta: thetaDeg,
    r,
  });
}

/**
 * Connection line (polyline). `points` = [[x,y], ...].
 * opts: color, width, dash, arrowEnd ('arrow'|'open'|'none'), arrowStart, rounded (corner radius in SVG)
 */
export function line(d, points, opts = {}) {
  const entry = {
    id: opts.id ?? nextId('l'),
    points,
    color: opts.color ?? PALETTE.line,
    width: opts.width ?? 1.6,
    dash: opts.dash ?? '',
    arrowEnd: opts.arrowEnd ?? 'none',
    arrowStart: opts.arrowStart ?? 'none',
    rounded: opts.rounded ?? 0,
  };
  d.lines.push(entry);
  return entry;
}

function normalizeLines(lines) {
  if (lines == null) return [];
  const list = Array.isArray(lines) ? lines : [lines];
  return list.map((entry) => (typeof entry === 'string' ? { text: entry } : entry)).filter((entry) => entry.text !== undefined && entry.text !== null);
}

function longestLine(lines) {
  return Math.max(0, ...lines.map((l) => String(l.text).length));
}

// ---------------------------------------------------------------------------
// Assembly connectors (ball-and-socket on a straight stem)
// ---------------------------------------------------------------------------

/**
 * Vertical assembly between a consumer edge and a provider edge.
 * consumerSide 'top' means the consumer is the upper box (Web → component),
 * 'bottom' means the consumer is below the provider (component → bus).
 * The consumer edge y is `consumerY`, provider edge y is `providerY`.
 * Returns the label anchor {x, y}.
 */
export function vAssembly(d, cx, consumerY, providerY, label, opts = {}) {
  const consumerAbove = consumerY < providerY;
  const color = opts.color ?? PALETTE.line;
  const ballR = 8;
  const socketR = 13;
  // Socket is 16px from the consumer edge, ball 16px from the provider edge,
  // and they are concentric in the middle of the gap.
  const mid = (consumerY + providerY) / 2;
  const cy = mid;
  const theta = consumerAbove ? 270 : 90; // arc opens toward the consumer
  // stems: consumer edge -> socket arc (cup edge at 16-11 = 5px from center? keep simple: to cup)
  const consumerStemEnd = consumerAbove ? cy - socketR : cy + socketR;
  const ballEdge = consumerAbove ? cy + ballR : cy - ballR;
  line(d, [[cx, consumerY], [cx, consumerStemEnd]], { color, width: opts.width ?? 1.6 });
  line(d, [[cx, ballEdge], [cx, providerY]], { color, width: opts.width ?? 1.6 });
  socket(d, cx, cy, theta, socketR, color);
  ball(d, cx, cy, ballR, color);
  if (label) {
    const labelX = cx + (opts.labelDx ?? 11);
    const labelY = (opts.labelY ?? cy - 10);
    text(d, labelX, labelY, [{ text: label, size: opts.labelSize ?? 11, bold: true, color: opts.labelColor ?? color }], {
      align: 'left',
    });
  }
  return { x: cx, y: cy };
}

/** Horizontal assembly between a left box and a right box. */
export function hAssembly(d, providerEdgeX, consumerEdgeX, cy, label, opts = {}) {
  const providerLeft = providerEdgeX < consumerEdgeX;
  const color = opts.color ?? PALETTE.line;
  const ballR = 8;
  const socketR = 13;
  const cx = (providerEdgeX + consumerEdgeX) / 2;
  const theta = providerLeft ? 0 : 180; // socket opens toward the consumer (right if provider is left)
  const providerStemEnd = providerLeft ? cx - ballR : cx + ballR;
  const socketEdge = providerLeft ? cx + socketR : cx - socketR;
  line(d, [[providerEdgeX, cy], [providerStemEnd, cy]], { color, width: 1.6 });
  line(d, [[socketEdge, cy], [consumerEdgeX, cy]], { color, width: 1.6 });
  ball(d, cx, cy, ballR, color);
  socket(d, cx, cy, theta, socketR, color);
  if (label) {
    text(d, cx, cy + (opts.labelDy ?? -16), [{ text: label, size: opts.labelSize ?? 10.5, bold: true, color: opts.labelColor ?? color }], {
      align: 'center',
    });
  }
  return { x: cx, y: cy };
}

/**
 * Routed connector with a socket at the consumer end and a ball at the provider end.
 * `points` must start at the consumer boundary and end at the provider boundary.
 * opts.socketDir: 'down' | 'right' | 'left' | 'up' = direction from the consumer
 *   edge into the routing channel (where the socket cup opens FROM).
 * opts.ballDir: direction from the provider edge out to the ball.
 */
export function routedConnector(d, points, opts = {}) {
  const color = opts.color ?? PALETTE.line;
  const width = opts.width ?? 1.6;
  const dash = opts.dash ?? '';
  const r = opts.iconOffset ?? 16;
  const ballR = 8;
  const socketR = 13;
  const pts = points.map((p) => [...p]);
  // direction vectors: from consumer boundary to socket center, and from provider boundary to ball center.
  const dir = (name) => {
    switch (name) {
      case 'down': return [0, 1];
      case 'up': return [0, -1];
      case 'left': return [-1, 0];
      case 'right': return [1, 0];
      default: return [0, 1];
    }
  };
  const thetaFor = (dxy) => {
    // angle in screen coordinates of the vector from provider to consumer
    const deg = (Math.atan2(dxy[1], dxy[0]) * 180) / Math.PI;
    return (deg + 360) % 360;
  };
  const sDir = dir(opts.socketDir ?? 'down');
  const bDir = dir(opts.ballDir ?? 'up');
  const start = pts[0];
  const end = pts[pts.length - 1];
  const sCenter = [start[0] + sDir[0] * r, start[1] + sDir[1] * r];
  const bCenter = [end[0] + bDir[0] * r, end[1] + bDir[1] * r];
  // Rewrite the polyline: consumer edge -> socket rim, ball rim -> provider edge.
  // SVG paints connector lines before shapes, so icons sit on top of the line
  // and the short stub into the box edge reads as a proper assembly connector.
  line(d, cleanPolyline(pts), { color, width, dash });
  // The cup opens towards the provider (away from the consumer edge).
  socket(d, sCenter[0], sCenter[1], thetaFor([-sDir[0], -sDir[1]]), socketR, color);
  ball(d, bCenter[0], bCenter[1], ballR, color);
  return { socket: sCenter, ball: bCenter };
}

function cleanPolyline(points) {
  const out = [];
  for (const p of points) {
    const prev = out[out.length - 1];
    if (!prev || Math.abs(prev[0] - p[0]) > 0.01 || Math.abs(prev[1] - p[1]) > 0.01) out.push(p);
  }
  return out;
}

/** Shifts the whole diagram down and adds a title block at the top. */
export function addHeader(d, title, subtitle, headerHeight = 58) {
  for (const shape of d.shapes) shape.y += headerHeight;
  for (const entry of d.lines) entry.points = entry.points.map(([x, y]) => [x, y + headerHeight]);
  d.height += headerHeight;
  const titleShape = {
    id: nextId('t'),
    type: 'text',
    x: 40,
    y: 12,
    w: d.width - 80,
    h: 26,
    lines: [{ text: title, size: 19, bold: true, color: PALETTE.ink }],
    fill: 'none',
    stroke: 'none',
    strokeWidth: 0,
    rx: 0,
    dash: '',
    align: 'left',
    padding: 0,
    opacity: 1,
    rotation: 0,
    z: 3,
    raw: true,
  };
  d.shapes.push(titleShape);
  if (subtitle) {
    d.shapes.push({
      ...titleShape,
      id: nextId('t'),
      y: 38,
      h: 18,
      lines: [{ text: subtitle, size: 10.5, color: PALETTE.muted }],
    });
  }
  return d;
}

// ---------------------------------------------------------------------------
// SVG renderer
// ---------------------------------------------------------------------------

function svgTextLines(shape) {
  const { x, y, w, h, lines, align, padding } = shape;
  const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
  const tx = align === 'center' ? x + w / 2 : align === 'right' ? x + w - padding : x + padding;
  const total = lines.reduce((sum, l, i) => {
    const size = l.size ?? shape.fontSize ?? 12;
    const lineH = size * 1.28;
    return sum + lineH + (i > 0 ? (l.gap ?? 2) : 0);
  }, 0);
  let cursor = y + (h - total) / 2;
  let svg = '';
  for (const l of lines) {
    const size = l.size ?? shape.fontSize ?? 12;
    const bold = l.bold ?? shape.bold ?? false;
    const italic = l.italic ?? false;
    const color = l.color ?? shape.color ?? PALETTE.ink;
    const lineH = size * 1.28;
    const baseline = cursor + lineH / 2 + size * 0.35;
    svg += `<text x="${f(tx)}" y="${f(baseline)}" text-anchor="${anchor}" font-size="${size}" font-weight="${bold ? 700 : 400}"${
      italic ? ' font-style="italic"' : ''
    } fill="${color}" font-family="'Segoe UI', 'Inter', 'Helvetica Neue', Arial, sans-serif">${esc(l.text)}</text>`;
    cursor += lineH + (l.gap ?? 2);
  }
  return svg;
}

function f(n) {
  return Math.round(n * 100) / 100;
}

function renderSvgShape(shape) {
  if (shape.type === 'text') {
    const backdrop = shape.bg
      ? `<rect x="${f(shape.x - 3)}" y="${f(shape.y - 1)}" width="${f(shape.w + 6)}" height="${f(shape.h + 2)}" rx="3" fill="#ffffff" fill-opacity="0.92"/>`
      : '';
    return `<g>${backdrop}${svgTextLines(shape)}</g>`;
  }
  if (shape.type === 'ellipse') {
    return `<ellipse cx="${f(shape.x + shape.w / 2)}" cy="${f(shape.y + shape.h / 2)}" rx="${f(shape.w / 2)}" ry="${f(shape.h / 2)}" fill="${shape.fill}" stroke="${shape.stroke}" stroke-width="${shape.strokeWidth}"/>`;
  }
  if (shape.type === 'socket') {
    const cx = shape.x + shape.w / 2;
    const cy = shape.y + shape.h / 2;
    const r = shape.r ?? shape.w / 2;
    const a0 = ((shape.theta - 90) * Math.PI) / 180;
    const a1 = ((shape.theta + 90) * Math.PI) / 180;
    const sx = cx + r * Math.cos(a0);
    const sy = cy + r * Math.sin(a0);
    const ex = cx + r * Math.cos(a1);
    const ey = cy + r * Math.sin(a1);
    return `<path d="M ${f(sx)} ${f(sy)} A ${r} ${r} 0 0 1 ${f(ex)} ${f(ey)}" fill="none" stroke="${shape.stroke}" stroke-width="${shape.strokeWidth}" stroke-linecap="round"/>`;
  }
  if (shape.type === 'diamond') {
    const cx = shape.x + shape.w / 2;
    const cy = shape.y + shape.h / 2;
    const pts = `${f(cx)},${f(shape.y)} ${f(shape.x + shape.w)},${f(cy)} ${f(cx)},${f(shape.y + shape.h)} ${f(shape.x)},${f(cy)}`;
    return `<g><polygon points="${pts}" fill="${shape.fill}" stroke="${shape.stroke}" stroke-width="${shape.strokeWidth}"/>${svgTextLines({
      ...shape,
      padding: 0,
    })}</g>`;
  }
  if (shape.type === 'db') {
    const { x, y, w, h } = shape;
    const ry = Math.min(14, h * 0.16);
    const rx = w / 2;
    const cx = x + w / 2;
    const body = `M ${f(x)} ${f(y + ry)} L ${f(x)} ${f(y + h - ry)} A ${f(rx)} ${f(ry)} 0 0 0 ${f(x + w)} ${f(y + h - ry)} L ${f(x + w)} ${f(y + ry)}`;
    const top = `M ${f(x)} ${f(y + ry)} A ${f(rx)} ${f(ry)} 0 0 1 ${f(x + w)} ${f(y + ry)}`;
    const label = svgTextLines({ ...shape, h: h - ry * 1.4, y: y + ry * 0.9 });
    return `<g><path d="${body}" fill="${shape.fill}" stroke="${shape.stroke}" stroke-width="${shape.strokeWidth}"/><path d="${top}" fill="none" stroke="${shape.stroke}" stroke-width="${shape.strokeWidth}"/>${label}</g>`;
  }
  if (shape.type === 'start' || shape.type === 'end') {
    const r = Math.min(shape.h / 2, 28);
    return `<g><rect x="${f(shape.x)}" y="${f(shape.y)}" width="${f(shape.w)}" height="${f(shape.h)}" rx="${r}" fill="${shape.fill}" stroke="${shape.stroke}" stroke-width="${shape.strokeWidth}"/>${svgTextLines(
      { ...shape, padding: 16 },
    )}</g>`;
  }
  // default rounded rectangle
  const dashAttr = shape.dash ? ` stroke-dasharray="${shape.dash}"` : '';
  return `<g><rect x="${f(shape.x)}" y="${f(shape.y)}" width="${f(shape.w)}" height="${f(shape.h)}" rx="${shape.rx}" fill="${shape.fill}"${
    shape.opacity !== 1 ? ` fill-opacity="${shape.opacity}"` : ''
  } stroke="${shape.stroke}" stroke-width="${shape.strokeWidth}"${dashAttr}/>${svgTextLines(shape)}</g>`;
}

function arrowPolygon(points, atEnd, color) {
  const n = points.length;
  const tip = atEnd ? points[n - 1] : points[0];
  const prev = atEnd ? points[n - 2] : points[1];
  if (!prev) return '';
  const dx = tip[0] - prev[0];
  const dy = tip[1] - prev[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const size = 9;
  const half = 4.2;
  const bx = tip[0] - ux * size;
  const by = tip[1] - uy * size;
  const p1 = `${f(tip[0])},${f(tip[1])}`;
  const p2 = `${f(bx - uy * half)},${f(by + ux * half)}`;
  const p3 = `${f(bx + uy * half)},${f(by - ux * half)}`;
  return `<polygon points="${p1} ${p2} ${p3}" fill="${color}"/>`;
}

function shorten(points, atEnd, amount) {
  const pts = points.map((p) => [...p]);
  const i = atEnd ? pts.length - 1 : 0;
  const j = atEnd ? pts.length - 2 : 1;
  if (!pts[j]) return pts;
  const dx = pts[j][0] - pts[i][0];
  const dy = pts[j][1] - pts[i][1];
  const len = Math.hypot(dx, dy) || 1;
  pts[i] = [pts[i][0] + (dx / len) * amount, pts[i][1] + (dy / len) * amount];
  return pts;
}

function renderSvgLine(entry) {
  let pts = entry.points;
  let arrows = '';
  if (entry.arrowEnd !== 'none') {
    arrows += arrowPolygon(pts, true, entry.color);
    pts = shorten(pts, true, 8);
  }
  if (entry.arrowStart !== 'none') {
    arrows += arrowPolygon(pts, false, entry.color);
    pts = shorten(pts, false, 8);
  }
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${f(p[0])} ${f(p[1])}`).join(' ');
  const dash = entry.dash ? ` stroke-dasharray="${entry.dash}"` : '';
  return `<g><path d="${d}" fill="none" stroke="${entry.color}" stroke-width="${entry.width}" stroke-linejoin="round" stroke-linecap="butt"${dash}/>${arrows}</g>`;
}

export function renderSvg(d) {
  const background = d.shapes.filter((shape) => shape.z <= 0);
  const foreground = d.shapes.filter((shape) => shape.z > 0);
  const body = [
    ...background.map(renderSvgShape),
    ...d.lines.map(renderSvgLine),
    ...foreground.map(renderSvgShape),
  ].join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${d.width}" height="${d.height}" viewBox="0 0 ${d.width} ${d.height}" role="img" aria-label="${esc(d.title)}">
<title>${esc(d.title)}</title>
<rect x="0" y="0" width="${d.width}" height="${d.height}" fill="${d.background}"/>
${body}
</svg>`;
}

// ---------------------------------------------------------------------------
// draw.io (mxGraph) renderer
// ---------------------------------------------------------------------------

function drawioValue(lines) {
  return lines
    .map((l) => {
      const size = l.size ?? 12;
      const color = l.color ?? PALETTE.ink;
      const weight = l.bold ? 'font-weight:700;' : '';
      const style = l.italic ? 'font-style:italic;' : '';
      return `<font style="font-size:${size}px;color:${color};${weight}${style}">${esc(l.text)}</font>`;
    })
    .join('<br>');
}

function drawioShapeStyle(shape) {
  const base = `html=1;whiteSpace=wrap;fontFamily=Segoe UI;`;
  switch (shape.type) {
    case 'text':
      return `text;${base}strokeColor=none;fillColor=none;align=${shape.align};verticalAlign=middle;spacing=0;`;
    case 'ellipse':
      return `ellipse;${base}fillColor=${shape.fill};strokeColor=${shape.stroke};strokeWidth=${shape.strokeWidth};`;
    case 'socket':
      return `text;${base}strokeColor=none;fillColor=none;align=center;verticalAlign=middle;fontSize=26;fontStyle=1;fontColor=${shape.stroke};rotation=${Math.round(shape.theta - 180)};`;
    case 'diamond':
      return `rhombus;${base}fillColor=${shape.fill};strokeColor=${shape.stroke};strokeWidth=${shape.strokeWidth};`;
    case 'db':
      return `shape=cylinder3;${base}boundedLbl=1;backgroundOutline=1;size=14;fillColor=${shape.fill};strokeColor=${shape.stroke};strokeWidth=${shape.strokeWidth};`;
    default: {
      const rounded = shape.rx > 0 ? 1 : 0;
      const dash = shape.dash ? 'dashed=1;dashPattern=6 4;' : '';
      return `rounded=${rounded};arcSize=${shape.rx > 0 ? Math.min(40, Math.round((shape.rx / Math.max(1, Math.min(shape.w, shape.h))) * 200)) : 0};${base}fillColor=${shape.fill};strokeColor=${shape.stroke};strokeWidth=${shape.strokeWidth};${dash}`;
    }
  }
}

export function renderDrawio(d) {
  const cells = [];
  let n = 2;
  cells.push(`<mxCell id="0"/><mxCell id="1" parent="0"/>`);

  for (const shape of d.shapes) {
    n += 1;
    let value;
    if (shape.type === 'socket') {
      value = '(';
    } else {
      value = drawioValue(shape.lines);
    }
    const padded = ['rect', 'diamond', 'db', 'start', 'end'].includes(shape.type);
    const style = `${drawioShapeStyle(shape)}${padded ? 'spacing=6;' : ''}`;
    cells.push(
      `<mxCell id="${d.id}_${n}" value="${esc(value)}" style="${style}" vertex="1" parent="1"><mxGeometry x="${f(shape.x)}" y="${f(shape.y)}" width="${f(shape.w)}" height="${f(shape.h)}" as="geometry"/></mxCell>`,
    );
  }

  for (const entry of d.lines) {
    n += 1;
    const pts = entry.points;
    const src = pts[0];
    const dst = pts[pts.length - 1];
    const middle = pts.slice(1, -1);
    const arrow = (kind) => {
      if (kind === 'arrow') return 'block;endFill=1;endSize=6;';
      if (kind === 'open') return 'open;endSize=8;';
      return 'none;';
    };
    const style = `edgeStyle=none;rounded=0;html=1;strokeColor=${entry.color};strokeWidth=${entry.width};${
      entry.dash ? 'dashed=1;dashPattern=6 4;' : ''
    }startArrow=${entry.arrowStart === 'none' ? 'none' : 'block'};startFill=1;endArrow=${entry.arrowEnd === 'none' ? 'none' : 'block'};endFill=1;endSize=6;fontFamily=Segoe UI;`;
    const waypoints = middle.length
      ? `<Array as="points">${middle.map((p) => `<mxPoint x="${f(p[0])}" y="${f(p[1])}"/>`).join('')}</Array>`
      : '';
    cells.push(
      `<mxCell id="${d.id}_${n}" value="" style="${style}" edge="1" parent="1"><mxGeometry relative="1" as="geometry"><mxPoint x="${f(src[0])}" y="${f(src[1])}" as="sourcePoint"/><mxPoint x="${f(dst[0])}" y="${f(dst[1])}" as="targetPoint"/>${waypoints}</mxGeometry></mxCell>`,
    );
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<mxfile host="app.diagrams.net" agent="Photo Gallery System diagram generator" version="24.7.17">
  <diagram id="${esc(d.id)}" name="${esc(d.title)}">
    <mxGraphModel dx="1422" dy="762" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="${d.width}" pageHeight="${d.height}" math="0" shadow="0" background="${d.background}">
      <root>
        ${cells.join('\n        ')}
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
`;
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

/**
 * Writes <outDir>/<id>.svg, <id>.drawio and (unless png === false) a 2x PNG
 * under <outDir>/png/<id>.png. Returns the list of written files.
 */
export async function emitDiagram(d, outDir, opts = {}) {
  mkdirSync(outDir, { recursive: true });
  const svgPath = path.join(outDir, `${d.id}.svg`);
  const drawioPath = path.join(outDir, `${d.id}.drawio`);
  const svg = renderSvg(d);
  writeFileSync(svgPath, svg, 'utf8');
  writeFileSync(drawioPath, renderDrawio(d), 'utf8');
  const written = [svgPath, drawioPath];
  if (opts.png !== false) {
    const pngDir = path.join(outDir, 'png');
    mkdirSync(pngDir, { recursive: true });
    const pngPath = path.join(pngDir, `${d.id}.png`);
    const density = opts.density ?? 144; // 2x
    const buffer = await sharp(Buffer.from(svg), { density }).png().toBuffer();
    writeFileSync(pngPath, buffer);
    written.push(pngPath);
  }
  return written;
}

/* BoardMindLy business module — local-first whiteboard / mind map PWA.
   Infinite canvas (pan/zoom/grid), notes/cards/shapes/connectors, mind-map auto-layout,
   5 self-built templates, PNG/PDF/JSON export, autosave to IndexedDB. Free: up to 3 board
   exports per month with a watermark. Pro: unlimited, no watermark, PDF, theme packs.
   All shapes/templates/style packs are self-built; no Miro / Whimsical / Excalidraw asset
   is reused. Single-user, no AI, no collaboration in v1. */
export const MODULE = {
  id: 'boardmind',
  title: 'Board',
  order: 40,
  async init(ctx) {
    const api = makeBoardMind(ctx);
    ctx.boardmind = api;
    return api;
  },
  render(el) {
    renderEditor(el);
  }
};

/* ------------------------------------------------------------------ */
const FREE_EXPORT_LIMIT = 3;
const EXPORT_PREFIX = 'boardmind_export_';
const SHAPE_KINDS = [
  { id: 'note', label: 'Note', w: 180, h: 120, color: '#fef3c7' },
  { id: 'card', label: 'Card', w: 200, h: 100, color: '#e0e7ff' },
  { id: 'rect', label: 'Rectangle', w: 180, h: 90, color: '#dcfce7' },
  { id: 'circle', label: 'Circle', w: 140, h: 140, color: '#fce7f3' },
  { id: 'text', label: 'Text', w: 200, h: 60, color: '#ffffff' },
  { id: 'arrow', label: 'Arrow', w: 140, h: 40, color: '#ffffff' }
];
const THEMES = [
  { id: 'violet', label: 'Violet', bg: '#faf5ff', ink: '#1e1b4b', accent: '#7c3aed', edge: '#a78bfa' },
  { id: 'ocean', label: 'Ocean', bg: '#f0f9ff', ink: '#0c4a6e', accent: '#0284c7', edge: '#38bdf8' },
  { id: 'forest', label: 'Forest', bg: '#f0fdf4', ink: '#052e16', accent: '#16a34a', edge: '#4ade80' },
  { id: 'sunset', label: 'Sunset', bg: '#fff7ed', ink: '#431407', accent: '#ea580c', edge: '#fb923c' },
  { id: 'mono', label: 'Mono', bg: '#fafafa', ink: '#171717', accent: '#171717', edge: '#a3a3a3' }
];
const TEMPLATES = [
  {
    id: 'brainstorm', label: 'Brainstorm',
    nodes: [
      { kind: 'card', text: 'Topic', x: -120, y: -40, w: 200, h: 80, color: '#e0e7ff' },
      { kind: 'note', text: 'Idea A', x: 180, y: -180, w: 180, h: 100, color: '#fef3c7' },
      { kind: 'note', text: 'Idea B', x: 180, y: -20, w: 180, h: 100, color: '#fef3c7' },
      { kind: 'note', text: 'Idea C', x: 180, y: 140, w: 180, h: 100, color: '#fef3c7' }
    ],
    edges: [{ from: 0, to: 1 }, { from: 0, to: 2 }, { from: 0, to: 3 }]
  },
  {
    id: 'roadmap', label: 'Roadmap',
    nodes: [
      { kind: 'rect', text: 'Q1', x: -300, y: -40, w: 150, h: 80, color: '#dcfce7' },
      { kind: 'rect', text: 'Q2', x: -100, y: -40, w: 150, h: 80, color: '#dcfce7' },
      { kind: 'rect', text: 'Q3', x: 100, y: -40, w: 150, h: 80, color: '#dcfce7' },
      { kind: 'rect', text: 'Q4', x: 300, y: -40, w: 150, h: 80, color: '#dcfce7' }
    ],
    edges: [{ from: 0, to: 1 }, { from: 1, to: 2 }, { from: 2, to: 3 }]
  },
  {
    id: 'swot', label: 'SWOT',
    nodes: [
      { kind: 'card', text: 'Strengths', x: -220, y: -160, w: 180, h: 120, color: '#dcfce7' },
      { kind: 'card', text: 'Weaknesses', x: 40, y: -160, w: 180, h: 120, color: '#fee2e2' },
      { kind: 'card', text: 'Opportunities', x: -220, y: 40, w: 180, h: 120, color: '#dbeafe' },
      { kind: 'card', text: 'Threats', x: 40, y: 40, w: 180, h: 120, color: '#fef3c7' }
    ],
    edges: []
  },
  {
    id: 'retro', label: 'Retrospective',
    nodes: [
      { kind: 'note', text: 'Went well', x: -240, y: -120, w: 180, h: 120, color: '#dcfce7' },
      { kind: 'note', text: 'To improve', x: 0, y: -120, w: 180, h: 120, color: '#fef3c7' },
      { kind: 'note', text: 'Actions', x: 240, y: -120, w: 180, h: 120, color: '#dbeafe' }
    ],
    edges: []
  },
  {
    id: 'meeting', label: 'Meeting notes',
    nodes: [
      { kind: 'card', text: 'Agenda', x: -200, y: -60, w: 180, h: 100, color: '#e0e7ff' },
      { kind: 'note', text: 'Item 1', x: 40, y: -160, w: 160, h: 90, color: '#fef3c7' },
      { kind: 'note', text: 'Item 2', x: 40, y: -30, w: 160, h: 90, color: '#fef3c7' },
      { kind: 'note', text: 'Item 3', x: 40, y: 100, w: 160, h: 90, color: '#fef3c7' }
    ],
    edges: [{ from: 0, to: 1 }, { from: 0, to: 2 }, { from: 0, to: 3 }]
  }
];

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function uid(p) { return (p || 'n') + '_' + Math.random().toString(36).slice(2, 9); }
function monthKey() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}
function exportCount() {
  try { return parseInt(window.localStorage.getItem(EXPORT_PREFIX + monthKey()) || '0', 10) || 0; }
  catch (e) { return 0; }
}
function recordExport() {
  try { window.localStorage.setItem(EXPORT_PREFIX + monthKey(), String(exportCount() + 1)); } catch (e) {}
}
function themeById(id) { return THEMES.find((t) => t.id === id) || THEMES[0]; }

/* ------------------------------------------------------------------ */
function drawNodeShape(g, n, th) {
  const c = n.color || th.accent;
  const x = n.x, y = n.y, w = n.w, h = n.h;
  if (n.kind === 'circle') {
    g.beginPath(); g.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
    g.fillStyle = c; g.fill(); g.strokeStyle = th.edge; g.lineWidth = 2; g.stroke();
    g.fillStyle = th.ink; g.font = '14px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(n.text || '').slice(0, 24), x + w / 2, y + h / 2);
  } else if (n.kind === 'note') {
    g.fillStyle = c; g.strokeStyle = th.edge; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w, y + h - 14); g.lineTo(x + w - 14, y + h); g.lineTo(x, y + h); g.closePath();
    g.fill(); g.stroke();
    g.fillStyle = th.ink; g.font = '14px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top';
    const lines = String(n.text || '').split('\n').slice(0, 5);
    lines.forEach((ln, i) => g.fillText(ln, x + 10, y + 10 + i * 18));
  } else if (n.kind === 'text') {
    g.fillStyle = th.ink; g.font = '16px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top';
    const lines = String(n.text || '').split('\n').slice(0, 3);
    lines.forEach((ln, i) => g.fillText(ln, x, y + i * 20));
  } else if (n.kind === 'arrow') {
    g.strokeStyle = th.edge; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x, y + h / 2); g.lineTo(x + w - 12, y + h / 2); g.stroke();
    g.fillStyle = th.edge;
    g.beginPath(); g.moveTo(x + w, y + h / 2); g.lineTo(x + w - 12, y + h / 2 - 7); g.lineTo(x + w - 12, y + h / 2 + 7); g.closePath(); g.fill();
  } else {
    g.fillStyle = c; g.strokeStyle = th.edge; g.lineWidth = 2;
    g.fillRect(x, y, w, h); g.strokeRect(x, y, w, h);
    g.fillStyle = th.ink; g.font = '14px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = String(n.text || '').split('\n').slice(0, 3);
    lines.forEach((ln, i) => g.fillText(ln, x + w / 2, y + h / 2 + (i - (lines.length - 1) / 2) * 18));
  }
}
function drawEdgeShape(g, e, nodes, th) {
  const a = nodes[e.from], b = nodes[e.to];
  if (!a || !b) return;
  const ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = b.x + b.w / 2, by = b.y + b.h / 2;
  g.strokeStyle = th.edge; g.lineWidth = 2;
  g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
  const ang = Math.atan2(by - ay, bx - ax);
  g.fillStyle = th.edge;
  g.beginPath(); g.moveTo(bx, by); g.lineTo(bx - 12 * Math.cos(ang - 0.4), by - 12 * Math.sin(ang - 0.4)); g.lineTo(bx - 12 * Math.cos(ang + 0.4), by - 12 * Math.sin(ang + 0.4)); g.closePath(); g.fill();
}
function boardBounds(board) {
  if (!board.nodes.length) return { minX: 0, minY: 0, w: 1600, h: 1000 };
  let minX = 0, minY = 0, maxX = 0, maxY = 0;
  for (const n of board.nodes) {
    minX = Math.min(minX, n.x); minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.w); maxY = Math.max(maxY, n.y + n.h);
  }
  return { minX, minY, w: Math.max(1600, maxX - minX + 160), h: Math.max(1000, maxY - minY + 160) };
}
function renderBoardCanvas(canvas, board, opts) {
  const th = board.theme || THEMES[0];
  const bounds = boardBounds(board);
  const scale = Math.min(1, 1600 / bounds.w, 1000 / bounds.h);
  canvas.width = Math.max(800, Math.round(bounds.w * scale));
  canvas.height = Math.max(500, Math.round(bounds.h * scale));
  const g = canvas.getContext('2d');
  g.fillStyle = th.bg; g.fillRect(0, 0, canvas.width, canvas.height);
  g.save(); g.scale(scale, scale); g.translate(-bounds.minX + 40, -bounds.minY + 40);
  for (const e of board.edges) drawEdgeShape(g, e, board.nodes, th);
  for (const n of board.nodes) drawNodeShape(g, n, th);
  if (opts && opts.watermark) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 0.35; g.fillStyle = '#111827'; g.font = '700 16px sans-serif'; g.textAlign = 'right';
    g.fillText('BoardMindLy', canvas.width - 20, canvas.height - 20);
    g.globalAlpha = 1;
  }
  g.restore();
}

/* Minimal single-image PDF (same writer as DesignForgeLy). */
function makePdfFromJpeg(jpegDataUrl, wPt, hPt, jpgW, jpgH) {
  const b64 = String(jpegDataUrl).split(',')[1] || '';
  const bin = atob(b64);
  const img = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) img[i] = bin.charCodeAt(i);
  const content = 'q\n' + wPt + ' 0 0 ' + hPt + ' 0 0 cm\n/Im0 Do\nQ\n';
  const contentBytes = new TextEncoder().encode(content);
  const objs = [];
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  objs.push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + wPt + ' ' + hPt + '] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>');
  objs.push('<< /Length ' + contentBytes.length + ' >>\nstream\n' + content + 'endstream');
  objs.push('<< /Type /XObject /Subtype /Image /Width ' + jpgW + ' /Height ' + jpgH + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + img.length + ' >>\nstream\n');
  let out = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 0; i < objs.length; i++) {
    offsets.push(out.length);
    out += (i + 1) + ' 0 obj\n' + objs[i] + (i === 4 ? '\n' : '\nendobj\n');
  }
  const xrefPos = out.length;
  out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
  for (let i = 1; i <= objs.length; i++) out += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF\n';
  const head = new TextEncoder().encode(out);
  const tail = new Uint8Array(head.length + img.length);
  tail.set(head, 0);
  tail.set(img, head.length);
  return new Blob([tail], { type: 'application/pdf' });
}

/* ------------------------------------------------------------------ */
function makeBoardMind(ctx) {
  const cfg = (ctx.config && ctx.config.boardmind) || {};
  const api = {
    freeExportLimit: cfg.freeExportLimit || FREE_EXPORT_LIMIT,
    isPro: () => Boolean(ctx.pro && ctx.pro.isPro && ctx.pro.isPro()),
    shapes: SHAPE_KINDS,
    themes: THEMES,
    templates: TEMPLATES,
    monthKey, exportCount, recordExport,
    renderBoardCanvas, boardBounds,
    async saveBoard(rec) {
      const now = Date.now();
      const clean = Object.assign({}, rec, { updatedAt: now });
      if (rec.id) return ctx.db.update('boards', rec.id, clean);
      clean.createdAt = now;
      return ctx.db.add('boards', clean);
    },
    async listBoards() { return ctx.db.getAll('boards'); }
  };
  ctx.boardmind = api;
  return api;
}

/* ------------------------------------------------------------------ */
let state = { board: null, sel: null, connectMode: false, drag: null, pan: null, autosave: null };
function renderEditor(el) {
  const api = el.__api;
  el.innerHTML =
    '<section class="panel">' +
      '<div class="row between"><div><h2>Whiteboard</h2>' +
      '<p class="muted small">Think on an infinite canvas: add notes, cards, shapes, and connectors, run a mind-map auto-layout, and export a PNG, a PDF, or JSON. Everything stays on your device (single-user, no cloud).</p></div>' +
      '<button class="ghost" data-x="new">New</button></div>' +
      '<div class="chips" data-x="shapes"></div>' +
      '<div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap">' +
        '<label class="inline"><span style="margin:0 6px 0 0">Theme</span><select data-x="theme"></select></label>' +
        '<button class="ghost" data-x="connect">Connect</button>' +
        '<button class="ghost" data-x="layoutLR">Layout L→R</button>' +
        '<button class="ghost" data-x="layoutTD">Layout Top-Down</button>' +
        '<button class="primary" data-x="png">Export PNG</button>' +
        '<button class="ghost" data-x="pdf">Export PDF (Pro)</button>' +
        '<button class="ghost" data-x="json">Export JSON</button>' +
        '<button class="ghost" data-x="save">Save board</button>' +
        '<button class="ghost" data-x="load">Load boards</button>' +
      '</div>' +
      '<div class="chips" style="margin-top:8px" data-x="templates"></div>' +
      '<p class="muted small" data-x="status"></p>' +
    '</section>' +
    '<section class="panel"><div data-x="stage" style="position:relative;height:70vh;overflow:hidden;border:1px solid var(--line,#e5e7eb);border-radius:8px;background:#f8fafc">' +
      '<div data-x="surface" style="position:absolute;top:0;left:0;transform-origin:0 0;width:0;height:0"></div>' +
      '<svg data-x="edges" style="position:absolute;top:0;left:0;width:0;height:0;overflow:visible;pointer-events:none"></svg>' +
    '</div></section>';

  const q = (x) => el.querySelector('[data-x="' + x + '"]');
  const stage = q('stage'), surface = q('surface'), edgesSvg = q('edges');
  const status = q('status');
  function setStatus(t) { status.textContent = t || ''; }
  function board() { return state.board; }

  function pageInit() {
    state.board = { title: 'Untitled board', theme: Object.assign({}, THEMES[0]), nodes: [], edges: [], viewport: { x: 40, y: 40, zoom: 1 } };
    const n0 = api.shapes[0];
    state.board.nodes.push({ id: uid('n'), kind: 'card', text: 'Central idea', x: -100, y: -50, w: 200, h: 80, color: '#e0e7ff' });
  }

  function draw() {
    if (!board()) return;
    const vp = board().viewport;
    surface.style.transform = 'translate(' + vp.x + 'px,' + vp.y + 'px) scale(' + vp.zoom + ')';
    surface.innerHTML = board().nodes.map((n, i) =>
      '<div data-node="' + n.id + '" style="position:absolute;left:' + n.x + 'px;top:' + n.y + 'px;width:' + n.w + 'px;height:' + n.h + 'px;cursor:move;user-select:none">' + nodeHtml(n, i) + '</div>').join('');
    /* Edges overlay (world coords → svg positioned at viewport origin). */
    edgesSvg.setAttribute('width', 1); edgesSvg.setAttribute('height', 1);
    edgesSvg.setAttribute('viewBox', (-vp.x / vp.zoom) + ' ' + (-vp.y / vp.zoom) + ' ' + (stage.clientWidth / vp.zoom) + ' ' + (stage.clientHeight / vp.zoom));
    edgesSvg.innerHTML = board().edges.map((e) => edgeSvg(e)).join('');
  }
  function nodeHtml(n) {
    const t = board().theme;
    if (n.kind === 'circle') return '<div style="width:100%;height:100%;border-radius:50%;background:' + n.color + ';border:2px solid ' + t.edge + ';display:flex;align-items:center;justify-content:center;font-size:13px;color:' + t.ink + ';padding:6px;text-align:center;overflow:hidden">' + esc(n.text) + '</div>';
    if (n.kind === 'note') return '<div style="width:100%;height:100%;background:' + n.color + ';border:1px solid ' + t.edge + ';padding:8px;font-size:13px;color:' + t.ink + ';overflow:hidden;border-radius:2px 12px 2px 2px">' + esc(n.text).replace(/\n/g, '<br>') + '</div>';
    if (n.kind === 'text') return '<div style="font-size:15px;color:' + t.ink + ';white-space:pre-wrap;overflow:hidden">' + esc(n.text) + '</div>';
    if (n.kind === 'arrow') return '<div style="width:100%;height:100%;position:relative"><div style="position:absolute;top:50%;left:0;right:12px;height:2px;background:' + t.edge + '"></div><div style="position:absolute;right:0;top:50%;transform:translateY(-50%);border-left:12px solid ' + t.edge + ';border-top:7px solid transparent;border-bottom:7px solid transparent"></div></div>';
    return '<div style="width:100%;height:100%;background:' + n.color + ';border:2px solid ' + t.edge + ';display:flex;align-items:center;justify-content:center;font-size:13px;color:' + t.ink + ';padding:6px;text-align:center;overflow:hidden">' + esc(n.text) + '</div>';
  }
  function edgeSvg(e) {
    const a = board().nodes.find((n) => n.id === e.from), b = board().nodes.find((n) => n.id === e.to);
    if (!a || !b) return '';
    const ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = b.x + b.w / 2, by = b.y + b.h / 2;
    return '<line x1="' + ax + '" y1="' + ay + '" x2="' + bx + '" y2="' + by + '" stroke="' + board().theme.edge + '" stroke-width="2" marker-end="url(#bmArrow)"></line>';
  }

  /* Shapes toolbar. */
  q('shapes').innerHTML = api.shapes.map((s) => '<button class="chip" data-sh="' + s.id + '">' + esc(s.label) + '</button>').join('');
  q('shapes').querySelectorAll('[data-sh]').forEach((b) => {
    b.addEventListener('click', () => {
      if (!board()) pageInit();
      const s = api.shapes.find((x) => x.id === b.dataset.sh) || api.shapes[0];
      const vp = board().viewport;
      const nx = Math.round((stage.clientWidth / 2 - vp.x) / vp.zoom - s.w / 2);
      const ny = Math.round((stage.clientHeight / 2 - vp.y) / vp.zoom - s.h / 2);
      board().nodes.push({ id: uid('n'), kind: s.id, text: s.label, x: nx, y: ny, w: s.w, h: s.h, color: s.color });
      draw(); scheduleSave(); setStatus('Added ' + s.label + '.');
    });
  });

  /* Templates. */
  q('templates').innerHTML = api.templates.map((t) => '<button class="chip" data-tpl="' + t.id + '">' + esc(t.label) + '</button>').join('');
  q('templates').querySelectorAll('[data-tpl]').forEach((b) => {
    b.addEventListener('click', () => {
      if (!board()) pageInit();
      const t = api.templates.find((x) => x.id === b.dataset.tpl) || api.templates[0];
      const ids = t.nodes.map(() => uid('n'));
      board().nodes = t.nodes.map((n, i) => Object.assign({ id: ids[i] }, n, { w: n.w || 180, h: n.h || 100 }));
      board().edges = t.edges.map((e) => ({ id: uid('e'), from: ids[e.from], to: ids[e.to] }));
      draw(); scheduleSave(); setStatus('Loaded "' + t.label + '" template.');
    });
  });

  q('theme').innerHTML = api.themes.map((t) => '<option value="' + t.id + '">' + esc(t.label) + '</option>').join('');
  q('theme').addEventListener('change', () => { if (board()) { board().theme = Object.assign({}, api.themes.find((t) => t.id === q('theme').value) || THEMES[0]); draw(); } });

  /* Node interactions (delegated). */
  stage.addEventListener('mousedown', (ev) => {
    const nodeEl = ev.target.closest('[data-node]');
    if (nodeEl) {
      const id = nodeEl.dataset.node;
      if (state.connectMode) {
        if (state.sel && state.sel !== id) { board().edges.push({ id: uid('e'), from: state.sel, to: id }); setStatus('Connected.'); state.connectMode = false; q('connect').textContent = 'Connect'; }
        else state.sel = id;
        draw(); scheduleSave(); return;
      }
      state.sel = id;
      state.drag = { id, ox: ev.clientX, oy: ev.clientY, nx: board().nodes.find((n) => n.id === id).x, ny: board().nodes.find((n) => n.id === id).y };
      ev.preventDefault();
    } else {
      state.pan = { ox: ev.clientX, oy: ev.clientY, vx: board().viewport.x, vy: board().viewport.y };
    }
  });
  window.addEventListener('mousemove', (ev) => {
    if (state.drag && board()) {
      const n = board().nodes.find((x) => x.id === state.drag.id);
      if (n) { n.x = Math.round(state.drag.nx + (ev.clientX - state.drag.ox) / board().viewport.zoom); n.y = Math.round(state.drag.ny + (ev.clientY - state.drag.oy) / board().viewport.zoom); draw(); }
    } else if (state.pan && board()) {
      board().viewport.x = state.pan.vx + (ev.clientX - state.pan.ox);
      board().viewport.y = state.pan.vy + (ev.clientY - state.pan.oy);
      draw();
    }
  });
  window.addEventListener('mouseup', () => {
    if (state.drag) { state.drag = null; scheduleSave(); }
    if (state.pan) { state.pan = null; }
  });
  stage.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    if (!board()) return;
    const vp = board().viewport;
    const factor = ev.deltaY < 0 ? 1.1 : 0.9;
    const nz = Math.max(0.2, Math.min(3, vp.zoom * factor));
    vp.zoom = nz;
    draw();
  }, { passive: false });

  /* Double-click node to edit text. */
  stage.addEventListener('dblclick', (ev) => {
    const nodeEl = ev.target.closest('[data-node]');
    if (!nodeEl || !board()) return;
    const n = board().nodes.find((x) => x.id === nodeEl.dataset.node);
    if (!n) return;
    const txt = window.prompt('Node text', n.text || '');
    if (txt != null) { n.text = txt; draw(); scheduleSave(); }
  });

  q('connect').addEventListener('click', () => {
    state.connectMode = !state.connectMode;
    q('connect').textContent = state.connectMode ? 'Connect: pick start then end' : 'Connect';
    setStatus(state.connectMode ? 'Click a start node, then an end node.' : '');
  });

  /* Auto-layouts. */
  function layoutTree(direction) {
    if (!board() || !board().nodes.length) return;
    const ids = board().nodes.map((n) => n.id);
    const hasIn = new Set();
    for (const e of board().edges) if (ids.indexOf(e.to) >= 0) hasIn.add(e.to);
    let root = ids.find((id) => !hasIn.has(id)) || ids[0];
    const kids = {};
    for (const e of board().edges) { (kids[e.from] = kids[e.from] || []).push(e.to); }
    const pos = {};
    function place(id, depth, idx) {
      const n = board().nodes.find((x) => x.id === id);
      if (!n) return;
      if (direction === 'td') { n.x = idx * 240; n.y = depth * 180; }
      else { n.x = depth * 300; n.y = idx * 140; }
      (kids[id] || []).forEach((k, i) => place(k, depth + 1, direction === 'td' ? i : i));
    }
    if (direction === 'td') { board().nodes.forEach((n, i) => { if (!kids[root] || !kids[root].includes(n.id)) place(n.id, 0, i); }); }
    else { let y = 0; board().nodes.forEach((n) => { if (!hasIn.has(n.id)) { place(n.id, 0, y); y += 2; } }); }
    board().viewport = { x: 60, y: 60, zoom: 1 };
    draw(); scheduleSave(); setStatus('Auto-layout applied (' + (direction === 'td' ? 'top-down' : 'left-right') + ').');
  }
  q('layoutLR').addEventListener('click', () => layoutTree('lr'));
  q('layoutTD').addEventListener('click', () => layoutTree('td'));

  /* Exports. */
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  q('png').addEventListener('click', () => {
    if (!board()) { setStatus('Add a shape first.'); return; }
    const free = !api.isPro();
    if (free && api.exportCount() >= api.freeExportLimit) {
      setStatus('Free tier: up to ' + api.freeExportLimit + ' board exports per month. Upgrade to Pro for unlimited exports and no watermark.');
      return;
    }
    const cnv = document.createElement('canvas');
    api.renderBoardCanvas(cnv, board(), { watermark: free });
    cnv.toBlob((blob) => { if (blob) { download(blob, 'board.png'); api.recordExport(); setStatus('Exported PNG (' + Math.round(blob.size / 1024) + ' KB).' + (free ? ' ' + (api.freeExportLimit - api.exportCount()) + ' free export left this month.' : '')); } }, 'image/png');
  });
  q('pdf').addEventListener('click', () => {
    if (!board()) { setStatus('Add a shape first.'); return; }
    if (!api.isPro()) { setStatus('PDF export is a Pro feature. Upgrade in the Pro tab.'); return; }
    const cnv = document.createElement('canvas');
    api.renderBoardCanvas(cnv, board(), {});
    const dataUrl = cnv.toDataURL('image/jpeg', 0.92);
    const blob = makePdfFromJpeg(dataUrl, 842, 595, cnv.width, cnv.height);
    download(blob, 'board.pdf');
    setStatus('Exported PDF (' + Math.round(blob.size / 1024) + ' KB).');
  });
  q('json').addEventListener('click', () => {
    if (!board()) { setStatus('Add a shape first.'); return; }
    const blob = new Blob([JSON.stringify({ title: board().title, theme: board().theme, nodes: board().nodes, edges: board().edges }, null, 2)], { type: 'application/json' });
    download(blob, 'board.json');
    setStatus('Exported JSON.');
  });

  /* Save / load. */
  q('save').addEventListener('click', async () => {
    if (!board()) { setStatus('Add a shape first.'); return; }
    await api.saveBoard({ id: null, name: board().title, board: JSON.parse(JSON.stringify(board())), ts: Date.now() });
    setStatus('Saved "' + board().title + '" to local storage.');
  });
  q('load').addEventListener('click', async () => {
    const list = await api.listBoards();
    if (!list.length) { setStatus('No saved boards yet.'); return; }
    const last = list[list.length - 1];
    state.board = JSON.parse(JSON.stringify(last.board));
    draw(); setStatus('Loaded "' + (last.name || 'board') + '".');
  });
  q('new').addEventListener('click', () => {
    state.board = null; pageInit(); draw(); setStatus('New board.');
  });

  function scheduleSave() {
    clearTimeout(state.autosave);
    state.autosave = setTimeout(() => {
      if (board()) api.saveBoard({ id: null, name: board().title, board: JSON.parse(JSON.stringify(board())), ts: Date.now() }).catch(() => {});
    }, 1500);
  }

  pageInit(); draw();
  setStatus('Free tier: up to ' + api.freeExportLimit + ' board exports per month (PNG/JSON, with a watermark). Pro: unlimited exports, no watermark, PDF export, and theme/style packs.');
}

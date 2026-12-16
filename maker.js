let uid = 0;
const nid = () => ++uid;

function textSeg(value = "") { return { id: nid(), type: "text", value }; }
function qNode(answer = "", clueText = "", hints = []) {
  return { id: nid(), type: "q", answer, hints: hints.slice(), clue: [textSeg(clueText)] };
}

const state = {
  title: "",
  root: { id: nid(), type: "root", clue: [textSeg("")] },
  selectedId: null
};
state.selectedId = state.root.id;

const $ = (s) => document.querySelector(s);
const crumbEl = $("#crumb");
const badgeEl = $("#nodeBadge");
const metaEl = $("#metaFields");
const clueEditorEl = $("#clueEditor");
const selHintEl = $("#selHint");
const previewEl = $("#preview");
const outEl = $("#out");
const errEl = $("#err");
const titleEl = $("#title");

function isQ(n) { return n && n.type === "q"; }
function isRoot(n) { return n && n.type === "root"; }

function walk(node, fn, parent = null, depth = 0) {
  fn(node, parent, depth);
  if (!node.clue) return;
  for (const c of node.clue) {
    if (isQ(c)) walk(c, fn, node, depth + 1);
  }
}
function findById(id, node = state.root, parent = null) {
  if (node.id === id) return { node, parent };
  for (const c of node.clue || []) {
    if (isQ(c)) {
      const r = findById(id, c, node);
      if (r) return r;
    }
  }
  return null;
}
function selected() {
  return (findById(state.selectedId) || {}).node || state.root;
}
function parentOf(id) {
  return (findById(id) || {}).parent || null;
}
function pathTo(id) {
  const path = [];
  function dfs(node) {
    path.push(node);
    if (node.id === id) return true;
    for (const c of node.clue || []) {
      if (isQ(c) && dfs(c)) return true;
    }
    path.pop();
    return false;
  }
  dfs(state.root);
  return path;
}

function labelFor(node) {
  if (isRoot(node)) return "Frase raíz";
  const a = (node.answer || "").trim();
  return a ? a : "(sin respuesta)";
}

function renderTree() {
  const g = document.getElementById('graph');
  g.innerHTML = '';
  const nodes = [];
  const links = [];
  function collect(node, depth, parent) {
    nodes.push({ node, depth, parent });
    if (parent) links.push({ parent, child: node });
    for (const c of node.clue || []) if (isQ(c)) collect(c, depth + 1, node);
  }
  collect(state.root, 0, null);

  const levels = new Map();
  for (const it of nodes) {
    if (!levels.has(it.depth)) levels.set(it.depth, []);
    levels.get(it.depth).push(it);
  }
  const levelKeys = [...levels.keys()].sort((a,b)=>a-b);
  const pos = new Map();
  const nodeW = 190, gapX = 36, gapY = 36, pad = 20, nodeH = 78;
  let maxW = 0;
  for (const d of levelKeys) {
    const arr = levels.get(d);
    const totalW = arr.length * nodeW + (arr.length - 1) * gapX;
    maxW = Math.max(maxW, totalW);
    arr.forEach((it, i) => {
      pos.set(it.node.id, { x: pad + i * (nodeW + gapX), y: pad + d * (nodeH + gapY), w: nodeW, h: nodeH, depth:d, i });
    });
  }
  for (const d of levelKeys) {
    const arr = levels.get(d);
    const totalW = arr.length * nodeW + (arr.length - 1) * gapX;
    const offset = Math.max(0, (maxW - totalW) / 2);
    arr.forEach((it) => { pos.get(it.node.id).x = pad + offset + it.i * (nodeW + gapX); });
  }

  // rebuild with index per level
  for (const d of levelKeys) {
    const arr = levels.get(d);
    const totalW = arr.length * nodeW + (arr.length - 1) * gapX;
    const offset = Math.max(0, (maxW - totalW) / 2);
    arr.forEach((it, i) => {
      const p = pos.get(it.node.id);
      p.x = pad + offset + i * (nodeW + gapX);
      p.y = pad + d * (nodeH + gapY);
    });
  }

  const W = Math.max(maxW + pad*2, 320);
  const H = Math.max((levelKeys.length ? (pad*2 + levelKeys.length*nodeH + (levelKeys.length-1)*gapY) : 140), 140);
  g.style.width = W + 'px';
  g.style.height = H + 'px';

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', W);
  svg.setAttribute('height', H);
  svg.style.width = W + 'px';
  svg.style.height = H + 'px';
  for (const l of links) {
    const a = pos.get(l.parent.id), b = pos.get(l.child.id);
    if (!a || !b) continue;
    const x1 = a.x + a.w/2, y1 = a.y + a.h;
    const x2 = b.x + b.w/2, y2 = b.y;
    const mid = y1 + (y2 - y1) / 2;
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', `M ${x1} ${y1} C ${x1} ${mid}, ${x2} ${mid}, ${x2} ${y2}`);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'rgba(255,64,64,0.45)');
    path.setAttribute('stroke-width', '2');
    svg.appendChild(path);
  }
  g.appendChild(svg);

  for (const it of nodes) {
    const p = pos.get(it.node.id);
    const el = document.createElement('div');
    el.className = 'g-node' + (isRoot(it.node) ? ' root' : '') + (it.node.id === state.selectedId ? ' sel' : '');
    el.style.left = p.x + 'px';
    el.style.top = p.y + 'px';
    el.style.height = p.h + 'px';
    const kind = document.createElement('div');
    kind.className = 'g-kind';
    kind.textContent = isRoot(it.node) ? 'raíz' : (it.depth > 1 ? 'anidada' : 'pregunta');
    const label = document.createElement('div');
    label.className = 'g-label';
    label.textContent = labelFor(it.node);
    el.append(kind, label);
    const meta = document.createElement('div');
    meta.className = 'g-meta';
    const kids = (it.node.clue||[]).filter(isQ).length;
    if (isRoot(it.node)) meta.textContent = kids + ' preguntas';
    else meta.textContent = (kids ? kids + ' sub · ' : 'hoja · ') + ((it.node.hints||[]).length) + ' pistas';
    el.append(meta);
    el.addEventListener('click', () => { state.selectedId = it.node.id; render(); });
    g.appendChild(el);
  }
}

function renderEditor() {
  const node = selected();
  // breadcrumb
  const path = pathTo(node.id);
  crumbEl.innerHTML = "";
  path.forEach((n, i) => {
    if (i > 0) crumbEl.append(document.createTextNode(" / "));
    const b = document.createElement("span");
    b.textContent = labelFor(n);
    b.style.cursor = "pointer";
    b.style.textDecoration = i === path.length - 1 ? "none" : "underline";
    b.style.color = i === path.length - 1 ? "#333" : "#a33";
    b.addEventListener("click", () => { state.selectedId = n.id; render(); });
    crumbEl.append(b);
  });

  if (isRoot(node)) {
    badgeEl.textContent = "Raíz (frase)";
    badgeEl.className = "badge root-b";
    $("#delBtn").disabled = true;
  } else {
    badgeEl.textContent = "Pregunta";
    badgeEl.className = "badge";
    $("#delBtn").disabled = false;
  }

  // meta fields
  metaEl.innerHTML = "";
  if (isRoot(node)) {
    const p = document.createElement("div");
    p.className = "muted";
    p.textContent = "La raíz es la frase final. No tiene respuesta ni pistas: solo contiene texto y preguntas anidadas.";
    metaEl.append(p);
  } else {
    const row = document.createElement("div");
    row.className = "split";
    const left = document.createElement("div");
    const l1 = document.createElement("label");
    l1.textContent = "Respuesta (se revela al acertar)";
    const ans = document.createElement("input");
    ans.type = "text";
    ans.value = node.answer || "";
    ans.placeholder = "respuesta...";
    ans.addEventListener("input", (e) => { node.answer = e.target.value; renderTree(); syncOutput(); });
    left.append(l1, ans);

    const right = document.createElement("div");
    const l2 = document.createElement("label");
    l2.textContent = "Pistas (una por línea)";
    const hints = document.createElement("textarea");
    hints.value = (node.hints || []).join("\n");
    hints.placeholder = "pista 1\npista 2";
    hints.style.minHeight = "72px";
    hints.addEventListener("input", (e) => {
      node.hints = e.target.value.split("\n").map(s => s.trim()).filter(Boolean);
      syncOutput();
    });
    right.append(l2, hints);
    row.append(left, right);
    metaEl.append(row);
  }

  renderClueEditor(node);
}

function renderClueEditor(node) {
  clueEditorEl.innerHTML = "";
  node.clue.forEach((seg, idx) => {
    if (seg.type === "text") {
      const span = document.createElement("span");
      span.className = "token token-text";
      span.contentEditable = "true";
      span.dataset.segId = seg.id;
      span.dataset.nodeId = node.id;
      span.spellcheck = false;
      span.textContent = seg.value;
      span.addEventListener("input", () => {
        seg.value = span.textContent;
        captureSelection();
        syncOutput();
      });
      span.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); document.execCommand("insertLineBreak"); }
      });
      span.addEventListener("mouseup", () => { captureSelection(); updateSelectionHint(); });
      span.addEventListener("keyup", () => { captureSelection(); updateSelectionHint(); });
      span.addEventListener("focus", updateSelectionHint);
      clueEditorEl.append(span);
    } else if (seg.type === "q") {
      const chip = document.createElement("span");
      chip.className = "token token-q";
      chip.dataset.segId = seg.id;
      chip.title = "Click para editar esta pregunta";
      const t = document.createElement("span");
      t.className = "ans";
      t.textContent = seg.answer ? seg.answer : "(pregunta)";
      const open = document.createElement("span");
      open.className = "open";
      open.textContent = "editar";
      chip.append(t, open);
      chip.addEventListener("click", (e) => { e.stopPropagation(); state.selectedId = seg.id; render(); });
      clueEditorEl.append(chip);
    }
  });
  updateSelectionHint();
}

function updateSelectionHint() {
  const info = getSelectionInClue();
  if (info && info.text.length > 0) {
    selHintEl.innerHTML = 'Selección: <span class="pick">' + escapeHtml(info.text) + '</span> → se usará como <b>respuesta</b>. Pulsa "Convertir selección en pregunta".';
  } else {
    selHintEl.textContent = "Tip: selecciona un trozo de texto y pulsa el botón para convertirlo en pregunta (la selección será la respuesta).";
  }
}

function escapeHtml(s) {
  return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}

let lastSelInfo = null;

function captureSelection() {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
  const range = sel.getRangeAt(0);
  let el = range.commonAncestorContainer;
  if (el.nodeType === 3) el = el.parentElement;
  const tokenEl = el && el.closest ? el.closest(".token-text") : null;
  if (!tokenEl || !clueEditorEl.contains(tokenEl)) return;
  if (!tokenEl.contains(range.startContainer) || !tokenEl.contains(range.endContainer)) return;
  const text = sel.toString();
  if (!text || !text.trim()) return;
  const pre = range.cloneRange();
  pre.selectNodeContents(tokenEl);
  pre.setEnd(range.startContainer, range.startOffset);
  const start = pre.toString().length;
  const end = start + text.length;
  const segId = Number(tokenEl.dataset.segId);
  lastSelInfo = { segId, start, end, text, nodeId: selected().id };
}

function getSelectionInClue() {
  // prefer live selection, fallback to captured
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
    const range = sel.getRangeAt(0);
    let el = range.commonAncestorContainer;
    if (el.nodeType === 3) el = el.parentElement;
    const tokenEl = el && el.closest ? el.closest(".token-text") : null;
    if (tokenEl && clueEditorEl.contains(tokenEl) && tokenEl.contains(range.startContainer) && tokenEl.contains(range.endContainer)) {
      const text = sel.toString();
      if (text && text.trim()) {
        const pre = range.cloneRange();
        pre.selectNodeContents(tokenEl);
        pre.setEnd(range.startContainer, range.startOffset);
        const start = pre.toString().length;
        const end = start + text.length;
        const segId = Number(tokenEl.dataset.segId);
        return { segId, start, end, text, nodeId: selected().id };
      }
    }
  }
  if (lastSelInfo && lastSelInfo.nodeId === selected().id) return lastSelInfo;
  return null;
}

function convertSelectionToQuestion() {
  const info = getSelectionInClue();
  if (!info) {
    const node = selected();
    const q = qNode("", "nueva pregunta", []);
    node.clue.push(textSeg(" "));
    node.clue.push(q);
    state.selectedId = q.id;
    render();
    return;
  }
  const node = selected();
  const idx = node.clue.findIndex(s => s.id === info.segId);
  if (idx < 0) return;
  const seg = node.clue[idx];
  if (seg.type !== "text") return;
  const full = seg.value;
  const before = full.slice(0, info.start);
  const picked = full.slice(info.start, info.end);
  const after = full.slice(info.end);
  const answer = picked.trim();
  if (!answer) return;
  const q = qNode(answer, "escribe aquí la pregunta", []);

  const newSegs = [];
  if (before) newSegs.push(textSeg(before));
  newSegs.push(q);
  if (after) newSegs.push(textSeg(after));
  node.clue.splice(idx, 1, ...newSegs);
  state.selectedId = q.id;
  window.getSelection().removeAllRanges();
  render();
  requestAnimationFrame(() => {
    const ta = metaEl.querySelector("textarea");
    const inp = metaEl.querySelector('input[type="text"]');
    // focus clue editor's text so user writes the question
    const firstText = clueEditorEl.querySelector(".token-text");
    if (firstText) { firstText.focus(); selectAllContent(firstText); }
    else if (inp) { inp.focus(); }
  });
}

function selectAllContent(el) {
  const r = document.createRange(); r.selectNodeContents(el);
  const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
}

function addTextSeg() {
  const node = selected();
  node.clue.push(textSeg(" "));
  render();
  // focus last text seg
  requestAnimationFrame(() => {
    const texts = clueEditorEl.querySelectorAll('.token-text');
    const last = texts[texts.length - 1];
    if (last) { last.focus(); placeCaretEnd(last); }
  });
}

function placeCaretEnd(el) {
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

function unwrapSelected() {
  const node = selected();
  if (!node || isRoot(node)) return;
  const parent = parentOf(node.id);
  if (!parent) return;
  const idx = (parent.clue || []).findIndex(c => c && c.id === node.id);
  if (idx < 0) return;
  const replacement = textSeg(node.answer || clueToPlain(node.clue) || "");
  parent.clue.splice(idx, 1, replacement);
  parent.clue = normalizeSegs(parent.clue);
  state.selectedId = parent.id;
  render();
}

function clueToPlain(clue) {
  return (clue || []).map(c => c.type === "text" ? c.value : (c.answer || "")).join("");
}

function cloneSeg(seg) {
  if (seg.type === "text") return textSeg(seg.value);
  const n = qNode(seg.answer, "", (seg.hints || []).slice());
  n.clue = seg.clue.map(cloneSeg);
  return n;
}

function normalizeSegs(segs) {
  const out = [];
  for (const s of segs) {
    if (s.type === "text") {
      if (out.length && out[out.length - 1].type === "text") out[out.length - 1].value += s.value;
      else out.push(textSeg(s.value));
    } else out.push(s);
  }
  if (!out.length) out.push(textSeg(""));
  return out;
}

function addQuestionToNode(node) {
  const q = qNode("", "nueva pregunta", []);
  node.clue.push(textSeg(" "));
  node.clue.push(q);
  node.clue = normalizeSegs(node.clue);
  state.selectedId = q.id;
  render();
}

// ---- export / preview ----
function buildClue(node, path) {
  const out = [];
  node.clue.forEach((c, i) => {
    if (c.type === "text") {
      out.push(c.value);
      return;
    }
    const ans = (c.answer || "").trim();
    if (!ans) throw new Error(`Falta respuesta en una pregunta (${path} > pregunta ${i + 1}).`);
    const built = compact(buildClue(c, `${path} > ${ans}`));
    if (built.length === 0) throw new Error(`La pregunta "${ans}" está vacía.`);
    const q = { answer: ans, clue: built.length === 1 ? built[0] : built };
    const hints = (c.hints || []).map(s => s.trim()).filter(Boolean);
    if (hints.length) q.hints = hints;
    out.push(q);
  });
  return out;
}

function compact(arr) {
  const res = [];
  for (const item of arr) {
    if (typeof item === "string") {
      if (item === "") continue;
      if (res.length && typeof res[res.length - 1] === "string") res[res.length - 1] += item;
      else res.push(item);
    } else {
      res.push(item);
    }
  }
  return res;
}

function buildPuzzle() {
  const title = (titleEl.value || "").trim() || "Puzzle";
  const clue = compact(buildClue(state.root, "raíz"));
  if (clue.length === 0) throw new Error("La raíz está vacía.");
  const hasQuestion = clue.some(x => typeof x === "object");
  if (!hasQuestion) throw new Error("Añade al menos una pregunta.");
  return { title, root: { clue: clue.length === 1 ? clue[0] : clue } };
}

function clueToSegs(clue) {
  let arr;
  if (clue == null || clue === "") arr = [];
  else if (typeof clue === "string") arr = [clue];
  else if (Array.isArray(clue)) arr = clue;
  else arr = [clue];
  const segs = [];
  for (const item of arr) {
    if (typeof item === "string") {
      segs.push(textSeg(item));
    } else if (item && typeof item === "object") {
      // nested question node
      if ("clue" in item || "answer" in item) {
        const q = qNode(item.answer || "", "", Array.isArray(item.hints) ? item.hints.slice() : []);
        q.clue = clueToSegs(item.clue);
        segs.push(q);
      } else {
        segs.push(textSeg(String(item)));
      }
    }
  }
  return normalizeSegs(segs);
}

function loadPuzzle(data) {
  if (!data || typeof data !== "object") throw new Error("JSON inválido.");
  const root = data.root;
  if (!root || typeof root !== "object") throw new Error("Falta root.");
  state.title = data.title || "";
  titleEl.value = state.title;
  state.root = { id: nid(), type: "root", clue: clueToSegs(root.clue) };
  state.selectedId = state.root.id;
  render();
}

function renderPreview() {
  previewEl.innerHTML = "";
  try {
    const puzzle = buildPuzzle();
    previewEl.append(renderPrevClue(puzzle.root.clue));
    errEl.textContent = "";
    return puzzle;
  } catch (e) {
    errEl.textContent = e.message;
    previewEl.textContent = "Corrige los errores para ver la vista previa.";
    return null;
  }
}

function renderPrevClue(clue) {
  const frag = document.createDocumentFragment();
  const arr = Array.isArray(clue) ? clue : [clue];
  arr.forEach((c) => {
    if (typeof c === "string") { frag.append(document.createTextNode(c)); return; }
    const wrap = document.createElement("span");
    wrap.className = "p-node";
    wrap.append(document.createTextNode("["));
    wrap.append(renderPrevClue(c.clue));
    wrap.append(document.createTextNode("]"));
    frag.append(wrap);
  });
  return frag;
}

function syncOutput() {
  const puzzle = renderPreview();
  outEl.value = puzzle ? JSON.stringify(puzzle, null, 2) : "";
}

function render() {
  lastSelInfo = null;
  renderTree();
  renderEditor();
  syncOutput();
}

// events
$("#makeQBtn").addEventListener("click", convertSelectionToQuestion);
$("#addTextBtn").addEventListener("click", addTextSeg);
$("#addRootQ").addEventListener("click", () => addQuestionToNode(state.root));
$("#delBtn").addEventListener("click", unwrapSelected);
titleEl.value = state.title;
titleEl.addEventListener("input", () => { state.title = titleEl.value; syncOutput(); });

$("#downloadBtn").addEventListener("click", () => {
  let puzzle; try { puzzle = buildPuzzle(); } catch(e) { errEl.textContent = e.message; return; }
  const blob = new Blob([JSON.stringify(puzzle, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "puzzle.json";
  a.click();
  URL.revokeObjectURL(a.href);
});

$("#copyBtn").addEventListener("click", async () => {
  let puzzle; try { puzzle = buildPuzzle(); } catch(e) { errEl.textContent = e.message; return; }
  const txt = JSON.stringify(puzzle, null, 2);
  try { await navigator.clipboard.writeText(txt); $("#copyBtn").textContent = "Copiado"; setTimeout(()=> $("#copyBtn").textContent="Copiar JSON", 1200); }
  catch (_) { outEl.select(); document.execCommand("copy"); }
});

$("#loadBtn").addEventListener("click", () => $("#loadFile").click());
$("#loadFile").addEventListener("change", async (e) => {
  const file = e.target.files && e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const txt = await file.text();
    const data = JSON.parse(txt);
    loadPuzzle(data);
    errEl.textContent = "";
  } catch (err) {
    errEl.textContent = "No se pudo cargar el JSON: " + err.message;
  }
});

// keep selection hint updated
document.addEventListener("selectionchange", () => {
  if (document.activeElement && clueEditorEl.contains(document.activeElement)) { captureSelection(); updateSelectionHint(); }
});

render();

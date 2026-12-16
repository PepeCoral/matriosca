const PUZZLE_URL = "./puzzle.json";

const state = { puzzle: null, selectedId: null, hintIndex: {} };
let nodeSeq = 0;

const $ = (id) => document.getElementById(id);
const puzzleEl = $("puzzle");
const hintsEl = $("hints");
const formEl = $("answer-form");
const inputEl = $("answer");
const statusEl = $("status");

const normalize = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9ñ\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();

function prepare(node) {
  if (typeof node === "string") return node;
  node.id = ++nodeSeq;
  node.solved = false;
  node.justSolved = false;
  let clue = node.clue;
  if (clue == null || clue === "") clue = [];
  if (typeof clue === "string") clue = [clue];
  if (!Array.isArray(clue)) clue = [clue];
  node.clue = clue.map(prepare);
  return node;
}

function isNode(x) {
  return x && typeof x === "object" && "clue" in x;
}

function isLeaf(node) {
  return node.clue.every((c) => !isNode(c) || c.solved);
}

function activeLeaves(node, out = []) {
  if (!isNode(node) || node.solved) return out;
  const children = node.clue.filter(isNode).filter((c) => !c.solved);
  if (children.length === 0) {
    if (node.answer) out.push(node); // leaf question
    return out; // root or empty container
  }
  children.forEach((c) => activeLeaves(c, out));
  return out;
}

function findNode(node, id) {
  if (!isNode(node) || node.solved) return null;
  if (node.id === id) return node;
  for (const c of node.clue) {
    const f = findNode(c, id);
    if (f) return f;
  }
  return null;
}

function renderClue(node, active) {
  const frag = document.createDocumentFragment();
  const open = document.createElement("span");
  open.className = "br";
  open.textContent = "[";
  frag.append(open);

  node.clue.forEach((c) => {
    if (typeof c === "string") {
      frag.append(document.createTextNode(c));
    } else if (c.solved) {
      const a = document.createElement("span");
      a.className = "answer" + (c.justSolved ? " pop" : "");
      a.textContent = c.answer;
      frag.append(a);
      if (c.justSolved) c.justSolved = false;
    } else {
      frag.append(renderClue(c, active));
    }
  });

  const close = document.createElement("span");
  close.className = "br";
  close.textContent = "]";
  frag.append(close);

  const wrap = document.createElement("span");
  wrap.className =
    "clue" +
    (isLeaf(node) ? " leaf" : "") +
    (active && active.id === node.id ? " selected" : "");
  wrap.dataset.id = node.id;
  if (isLeaf(node)) {
    wrap.tabIndex = 0;
    wrap.addEventListener("click", (e) => {
      e.stopPropagation();
      selectNode(node.id);
    });
  }
  wrap.append(frag);
  return wrap;
}

function renderRoot(root, active) {
  const frag = document.createDocumentFragment();
  root.clue.forEach((c) => {
    if (typeof c === "string") {
      frag.append(document.createTextNode(c));
    } else if (c.solved) {
      const a = document.createElement("span");
      a.className = "answer" + (c.justSolved ? " pop" : "");
      a.textContent = c.answer;
      frag.append(a);
      if (c.justSolved) c.justSolved = false;
    } else {
      frag.append(renderClue(c, active));
    }
  });
  return frag;
}

function renderPuzzle() {
  puzzleEl.innerHTML = "";
  const root = state.puzzle.root;
  const leaves = activeLeaves(root);
  const active = getSelected();
  puzzleEl.append(renderRoot(root, active));
  if (leaves.length === 0) {
    statusEl.textContent = "Completado";
    hintsEl.innerHTML = "";
    formEl.classList.add("done");
    puzzleEl.classList.add("done");
  } else {
    formEl.classList.remove("done");
    puzzleEl.classList.remove("done");
    statusEl.textContent =
      leaves.length +
      (leaves.length === 1 ? " pista activa" : " pistas activas");
  }
}

function wrapSolved(text, big) {
  const s = document.createElement("span");
  s.className = "answer pop" + (big ? " final" : "");
  s.textContent = text;
  return s;
}

function getSelected() {
  const leaves = activeLeaves(state.puzzle.root);
  if (!leaves.length) return null;
  let sel = leaves.find((n) => n.id === state.selectedId);
  if (!sel) sel = leaves[0];
  state.selectedId = sel.id;
  return sel;
}

function selectNode(id) {
  const node = findNode(state.puzzle.root, id);
  if (!node || !isLeaf(node)) return;
  state.selectedId = id;
  render();
  inputEl.focus();
}

function eyeIcon() {
  return '<span class="eye"><svg class="eye-closed" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12c2.5 4 5.5 6 9 6s6.5-2 9-6"/><path d="M12 18v2M7.5 17l-1 1.8M16.5 17l1 1.8M4.5 14.5 3 16M19.5 14.5 21 16"/></svg><svg class="eye-open" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/></svg></span>';
}

function renderHints(animateLast = false) {
  hintsEl.innerHTML = "";
  const sel = getSelected();
  if (!sel) return;
  const shown = state.hintIndex[sel.id] || 0;
  const hints = sel.hints || [];
  const total = hints.length;

  const list = document.createElement("div");
  list.className = "hint-list";
  for (let i = 0; i < shown; i++) {
    const item = document.createElement("div");
    item.className = "hint-item" + (animateLast && i === shown - 1 ? " pop-in" : "");
    item.textContent = hints[i];
    list.append(item);
  }
  if (shown > 0) hintsEl.append(list);

  if (shown < total) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "hint hint-btn";
    btn.innerHTML =
      eyeIcon() +
      `<span class="hint-text">Ver pista ${shown + 1}/${total}</span>`;
    btn.addEventListener("click", () => {
      state.hintIndex[sel.id] = shown + 1;
      renderHints(true);
    });
    hintsEl.append(btn);
  } else if (total === 0) {
    const div = document.createElement("div");
    div.className = "hint revealed muted";
    div.innerHTML =
      '<span class="hint-text">Sin pistas para esta pregunta</span>';
    hintsEl.append(div);
  }

  if (shown >= total) {
    const reveal = document.createElement("button");
    reveal.type = "button";
    reveal.className = "hint hint-btn reveal-btn";
    reveal.innerHTML = `<span class="hint-text">Revelar respuesta</span>`;
    reveal.addEventListener("click", () => revealAnswer(sel));
    hintsEl.append(reveal);
  }
}

function render() {
  renderPuzzle();
  renderHints();
}

function shake(el) {
  el.classList.remove("shake");
  void el.offsetWidth;
  el.classList.add("shake");
}

function solveNode(node) {
  node.solved = true;
  node.justSolved = true;
  const leaves = activeLeaves(state.puzzle.root);
  state.selectedId = leaves[0] ? leaves[0].id : null;
  render();
  pulse(puzzleEl);
}

function tryAnswer(raw) {
  const sel = getSelected();
  if (!sel) return;
  if (normalize(raw) === normalize(sel.answer)) {
    inputEl.value = "";
    solveNode(sel);
  } else {
    shake(formEl);
    inputEl.select();
  }
}

function revealAnswer(node) {
  if (!node || node.solved) return;
  inputEl.value = "";
  solveNode(node);
}

function pulse(el) {
  el.classList.remove("pulse");
  void el.offsetWidth;
  el.classList.add("pulse");
}

formEl.addEventListener("submit", (e) => {
  e.preventDefault();
  const v = inputEl.value.trim();
  if (v) tryAnswer(v);
});

function syncViewport() {
  const vv = window.visualViewport;
  if (!vv) return;
  const keyboard = window.innerHeight - vv.height - vv.offsetTop;
  document.body.classList.toggle("keyboard-open", keyboard > 80);
}
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", syncViewport);
  window.visualViewport.addEventListener("scroll", syncViewport);
  syncViewport();
}
inputEl.addEventListener("focus", () => {
  setTimeout(() => inputEl.scrollIntoView({ block: "nearest", behavior: "smooth" }), 200);
});

const FALLBACK_PUZZLE = {
  title: "Absolute Donde Siempre",
  root: {
    clue: [
      {
        answer: "Don",
        clue: [
          {
            answer: "Miguel",
            clue: [
              "Famoso por haber reciclado una ",
              {
                answer: "PR",
                clue: "DIOS QUE BUEN __",
              },
            ],
          },
          " tiene el ___ de no hacer nada a la primera",
        ],
      },
      "de ",
      {
        answer: "Siempre",
        clue: [
          "Antonimo de ",
          {
            answer: "nunca",
            clue: "Donde Siempre como _____",
          },
        ],
      },
      " es un ",
      {
        answer: "mar",
        clue: [
          "Donde desemboca un ",
          {
            answer: "rio",
            clue: 'El """___"""',
            hints: ["Sevilla"],
          },
        ],
      },
      "ketplace de ",
      {
        answer: "comer",
        clue: [
          "Acción muy repetida por ",
          {
            answer: "Pablo",
            clue: [
              "Persona que le gusta mucho ",
              {
                answer: "Java",
                clue: "AbstractSingletonFactoryBuilderProviderManager",
                hints: ["Lenguaje de programación"],
              },
              "Script",
            ],
          },
        ],
      },
      "cio l",
      {
        answer: "oca",
        clue: [
          "De ",
          {
            answer: "puente",
            clue: [
              {
                answer: "Pasarela",
                clue: "Hotel hotel hotel hotel...",
              },
            ],
          },
          " a **** y tiro porque me lleva la ",
          {
            answer: "corri",
            clue: [
              "Preterito Perfecto Simple del Indicativo del verbo ",
              {
                answer: "correr",
                clue: [
                  {
                    answer: "Deporte",
                    clue: 'Lo que hay que "asé"',
                    hints: ["Cristina Cavanillas"],
                  },
                  " que consiste en poner un pie detras del otro",
                ],
              },
              " en primera persona",
            ],
          },
          "ente",
        ],
      },
      "l ",
    ],
  },
};

async function init() {
  try {
    let data;
    try {
      const res = await fetch(PUZZLE_URL);
      if (!res.ok) throw new Error(res.status);
      data = await res.json();
    } catch (_) {
      data = FALLBACK_PUZZLE;
    }
    state.puzzle = data;
    prepare(state.puzzle.root);
    const leaves = activeLeaves(state.puzzle.root);
    state.selectedId = leaves[0] ? leaves[0].id : null;
    statusEl.textContent = data.title || "Puzzle";
    render();
    inputEl.focus();
  } catch (err) {
    statusEl.textContent = "No se pudo cargar el puzzle";
    console.error(err);
  }
}

init();

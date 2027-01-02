"use strict";
/*
 * Problem Notes for AtCoder（非公式）
 * 1. 問題のURLを入れると、その1問だけを読んでノートにする
 * 2. 考察を手伝う（計算量の目安、手書き、グラフの図）。AIは使わない
 * 3. サンプルをまとめてテストする（自分のPCのPythonで動かす）
 * 4. コードをコピーして、AtCoderのページを開く。貼り付けと提出は人がする
 */
const obsidian = require("obsidian");
const { EditorSelection, Prec } = require("@codemirror/state");
const { keymap } = require("@codemirror/view");

const PANEL = "problem-notes-for-atcoder";
const STATS = "problem-notes-stats"; // 集計を出すコードブロックの名前
const STATS_NOTE = [
  "---", "problem_notes: stats", "---", "",
  "```" + STATS, "PC版のObsidianでこのノートを開くと、ここに集計が出ます。", "```", "",
].join("\n");
const ICON = "trophy";

const DEFAULT_SETTINGS = {
  folder: "atcoder",
  complexityHints: true,
  autoIndent: true,
  pythonPath: "",
  openPage: "task",
  sideBySide: false, // 取り込んだら、問題文とコードを並べて開く
  snippets: null, // null なら DEFAULT_SNIPPETS
  statsNoteMade: false, // 消した人には、もう勝手に作らない
  panelShown: false, // はじめてオンにしたときだけ、パネルを自動で開く
};

// ---------- ノートを読む ----------

/** AtCoder の問題URLを探す。プロパティの url を優先し、なければ本文の最初のリンク */
function findTask(text) {
  const pattern = /https:\/\/atcoder\.jp\/contests\/([\w-]+)\/tasks\/([\w-]+)/;
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  const m = (frontmatter && pattern.exec(frontmatter[1])) || pattern.exec(text);
  return m ? { contest: m[1], task: m[2] } : null;
}

/** Python のコードブロックを全部集める */
function findPythonBlocks(text) {
  const lines = text.split(/\r?\n/);
  const blocks = [];
  let open = null;
  lines.forEach((line, i) => {
    if (!open) {
      const m = /^(`{3,}|~{3,})\s*([\w+-]*)/.exec(line);
      if (m) open = { fence: m[1], python: /^(python3?|py)$/i.test(m[2]), start: i };
      return;
    }
    const close = /^(`{3,}|~{3,})\s*$/.exec(line);
    if (close && close[1][0] === open.fence[0] && close[1].length >= open.fence.length) {
      if (open.python) blocks.push({ start: open.start, end: i, code: lines.slice(open.start + 1, i).join("\n") });
      open = null;
    }
  });
  return blocks;
}

/** カーソルのあるブロック。なければ最後のブロック */
function pickBlock(blocks, cursorLine) {
  if (!blocks.length) return null;
  return blocks.find((b) => cursorLine >= b.start && cursorLine <= b.end) || blocks[blocks.length - 1];
}

// ---------- 問題ページを読む ----------

/** URL か「abc300_c」のような問題IDから、問題の場所を出す */
function parseProblemInput(input) {
  const text = input.trim();
  const found = findTask(text);
  if (found) return found;
  const id = /^([a-z]+\d+)_(\w+)$/i.exec(text);
  return id ? { contest: id[1].toLowerCase(), task: text.toLowerCase() } : null;
}

/** 数式の中身を、コードブロックで読める文字にする */
function plainTex(tex) {
  return tex
    .replace(/\\(?:ldots|dots|cdots|dotsc|dotsb)\b/g, "…").replace(/\\vdots\b/g, "⋮").replace(/\\ddots\b/g, "⋱")
    .replace(/\\leqq?\b|\\le\b/g, "≤").replace(/\\geqq?\b|\\ge\b/g, "≥").replace(/\\lt\b/g, "<").replace(/\\gt\b/g, ">")
    .replace(/\\times\b/g, "×").replace(/\\(?:mathrm|text|mathtt|mathit|texttt|textrm|operatorname)\{([^{}]*)\}/g, "$1")
    .replace(/\\(?:hspace|vspace)\{[^{}]*\}/g, " ").replace(/\\(?:quad|qquad)\b|\\[ ,;:!]|~/g, " ")
    .replace(/([_^])\{(\w)\}/g, "$1$2").replace(/\\([{}_%#&$|])/g, "$1");
}

/** 問題文のHTMLをMarkdownにする */
function toMarkdown(root, baseUrl) {
  const SKIP = new Set(["SCRIPT", "STYLE", "IFRAME", "BUTTON", "HR", "NOSCRIPT", "TEMPLATE"]);
  const BLOCK = new Set(["P", "DIV", "SECTION", "UL", "OL", "PRE", "TABLE", "H1", "H2", "H3", "H4", "H5", "H6", "HR", "BLOCKQUOTE", "DETAILS", "SUMMARY", "FIGURE", "DL", "DT", "DD", "CENTER"]);
  const abs = (u) => { try { return new URL(u, baseUrl).href; } catch { return ""; } };
  const skip = (n) => SKIP.has(n.tagName) || n.classList.contains("btn") || n.classList.contains("div-btn-copy");
  const raw = (n) => {
    if (n.nodeType === 3) return n.data;
    if (n.nodeType !== 1 || skip(n)) return "";
    if (n.tagName === "BR") return "\n";
    if (n.tagName === "VAR") return plainTex(n.textContent);
    return [...n.childNodes].map(raw).join("");
  };
  const fence = (text) => {
    const body = text.replace(/\r\n?/g, "\n").replace(/^\n/, "").replace(/\s+$/, "");
    const ticks = "`".repeat(Math.max(3, ...(body.match(/`+/g) || []).map((t) => t.length + 1)));
    return `${ticks}\n${body}\n${ticks}`;
  };
  const inline = (n) => {
    if (n.nodeType === 3) return n.data.replace(/\s+/g, " ").replace(/([\\`*_<[\]$~])/g, "\\$1");
    if (n.nodeType !== 1 || skip(n)) return "";
    const kids = () => [...n.childNodes].map(inline).join("");
    switch (n.tagName) {
      case "VAR": { const t = n.textContent.replace(/\s+/g, " ").trim(); return t ? `$${t}$` : ""; }
      case "CODE": case "TT": case "KBD": {
        const t = raw(n);
        if (!t.trim()) return t;
        const ticks = "`".repeat(Math.max(1, ...(t.match(/`+/g) || []).map((x) => x.length + 1)));
        return ticks.length > 1 ? `${ticks} ${t} ${ticks}` : `\`${t}\``;
      }
      case "STRONG": case "B": { const t = kids().trim(); return t ? `**${t}**` : ""; }
      case "EM": case "I": { const t = kids().trim(); return t ? `*${t}*` : ""; }
      case "SUP": return `<sup>${kids()}</sup>`;
      case "SUB": return `<sub>${kids()}</sub>`;
      case "BR": return "\n";
      case "IMG": return `![](${abs(n.getAttribute("src"))})`;
      case "A": { const t = kids().trim(), h = n.getAttribute("href"); return t && h ? `[${t}](${abs(h)})` : t; }
      default: return kids();
    }
  };
  const indent = (text, pad) => text.split("\n").map((l, i) => (i && l ? pad + l : l)).join("\n");
  const list = (n) => [...n.children].filter((c) => c.tagName === "LI" || /^[UO]L$/.test(c.tagName)).map((li, i) => {
    const mark = n.tagName === "OL" ? `${i + 1}. ` : "- ";
    return mark + indent((li.tagName === "LI" ? blocks(li) : [list(li)]).join("\n"), " ".repeat(mark.length));
  }).join("\n");
  const table = (n) => {
    const rows = [...n.querySelectorAll("tr")].map((tr) => [...tr.children].map((c) => [...c.childNodes].map(inline).join("").trim().replace(/\n/g, " ").replace(/\|/g, "\\|")));
    if (!rows.length) return "";
    const width = Math.max(...rows.map((r) => r.length));
    const line = (r) => `| ${Array.from({ length: width }, (_, i) => r[i] || "").join(" | ")} |`;
    return [line(rows[0]), `|${" --- |".repeat(width)}`, ...rows.slice(1).map(line)].join("\n");
  };
  function blocks(node) {
    const out = [];
    let run = "";
    const flush = () => { const t = run.replace(/ *\n */g, "\n").trim(); if (t) out.push(t); run = ""; };
    for (const c of node.childNodes) {
      if (c.nodeType === 1 && skip(c)) { if (c.tagName === "HR") flush(); continue; }
      const hasBlock = c.nodeType === 1 && (BLOCK.has(c.tagName) || c.querySelector("p,div,section,ul,ol,pre,table,h1,h2,h3,h4"));
      if (!hasBlock) { run += inline(c); continue; }
      flush();
      if (/^H[1-6]$/.test(c.tagName)) {
        const t = inline(c).trim();
        if (t) out.push(`${"#".repeat(Math.min(6, Math.max(2, +c.tagName[1] - 1)))} ${t}`);
      } else if (c.tagName === "PRE") out.push(fence(raw(c)));
      else if (/^[UO]L$/.test(c.tagName)) { const t = list(c); if (t) out.push(t); }
      else if (c.tagName === "TABLE") { const t = table(c); if (t) out.push(t); }
      else if (c.tagName === "BLOCKQUOTE") out.push(blocks(c).join("\n\n").replace(/^/gm, "> "));
      else out.push(...blocks(c));
    }
    flush();
    return out;
  }
  return blocks(root).join("\n\n");
}

/** ページから、ノートに必要なものを集める */
function readProblem(doc, url) {
  const m = /^\/contests\/([\w-]+)\/tasks\/([\w-]+)$/.exec(new URL(url).pathname);
  const statement = doc.querySelector("#task-statement");
  if (!m || !statement) return null;
  const heading = doc.querySelector("#main-container span.h2, #main-container .h2");
  const title = (heading && [...heading.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join("").trim()) || doc.title.trim() || m[2];
  const limits = [...doc.querySelectorAll("#main-container p")].map((p) => p.textContent).find((t) => /実行時間制限|Time Limit/.test(t)) || "";
  const time = /([\d.]+)\s*(msec|ms|sec)/i.exec(limits);
  return {
    contest: m[1], task: m[2], title,
    url: `https://atcoder.jp/contests/${m[1]}/tasks/${m[2]}`,
    contestTitle: (doc.querySelector("a.contest-title")?.textContent || m[1]).trim(),
    timeLimit: time ? +time[1] / (/^ms/i.test(time[2]) ? 1000 : 1) : null,
    statement: toMarkdown(statement.querySelector(".lang-ja") || statement, url),
  };
}

// ---------- コピーした問題ページを読む ----------

const TEX_SYMBOLS = {
  "≤": "\\leq", "≥": "\\geq", "≠": "\\neq", "<": "\\lt", ">": "\\gt", "×": "\\times", "⋅": "\\cdot", "÷": "\\div", "±": "\\pm",
  "…": "\\ldots", "⋯": "\\cdots", "⋮": "\\vdots", "⋱": "\\ddots", "∑": "\\sum", "∏": "\\prod", "⊕": "\\oplus", "∈": "\\in", "∉": "\\notin", "⊂": "\\subset", "⊆": "\\subseteq",
  "∪": "\\cup", "∩": "\\cap", "∅": "\\emptyset", "→": "\\to", "←": "\\leftarrow", "↔": "\\leftrightarrow", "⇒": "\\Rightarrow", "≡": "\\equiv", "∣": "\\mid", "∞": "\\infty",
  "⌊": "\\lfloor", "⌋": "\\rfloor", "⌈": "\\lceil", "⌉": "\\rceil", "∧": "\\land", "∨": "\\lor", "¬": "\\lnot", "−": "-", "{": "\\{", "}": "\\}", "%": "\\%", "#": "\\#", "&": "\\&", "_": "\\_", "$": "\\$",
};

/** \ldots のような命令のすぐあとに文字が来るときだけ、間を空ける */
function joinTex(a, b) { return a + (/\\[A-Za-z]+$/.test(a) && /^[A-Za-z]/.test(b) ? " " : "") + b; }

/** コピーすると数式の元の書き方（TeX）は消えるので、残っている MathML から作り直す */
function mathToTex(node) {
  if (node.nodeType === 3) return node.data.trim();
  if (node.nodeType !== 1) return "";
  const kids = [...node.children];
  const all = () => {
    let out = "", letters = "";
    const flush = () => { if (letters) out = joinTex(out, `\\mathrm{${letters}}`); letters = ""; };
    for (const n of node.childNodes) {
      // \mathrm{query} は、1文字ずつに分かれている
      if (n.localName === "mi" && n.getAttribute("mathvariant") === "normal" && /^[A-Za-z]$/.test(n.textContent)) { letters += n.textContent; continue; }
      flush();
      const t = mathToTex(n);
      // 不等号や足し算の前後だけ、読みやすいように空ける
      if (n.localName === "mo" && out && /^(?:[=+-]|\\(?:leq|geq|neq|lt|gt|times|equiv|in|to|oplus|cdot|div|pm|mid|subset|subseteq|cup|cap|land|lor|Rightarrow))$/.test(t)) out += ` ${t} `;
      else out = joinTex(out, t);
    }
    flush();
    return out.trim();
  };
  const group = (n) => { const t = mathToTex(n); return t.length === 1 ? t : `{${t}}`; };
  const base = (n) => { const t = mathToTex(n); return /^(?:\\[A-Za-z]+|\w+|[)\]|]|\\(?:mathrm|text)\{\w+\})$/.test(t) ? t : `{${t}}`; };
  switch (node.localName) {
    case "annotation": case "annotation-xml": return "";
    case "mn": return node.textContent.trim();
    case "mtext": { const t = node.textContent.replace(/\u00a0/g, " "); return t.trim() ? `\\text{${t}}` : "\\ "; }
    case "mi": case "mo": {
      const t = node.textContent.replace(/[\u2061-\u2064\u200b]/g, "").trim();
      if (TEX_SYMBOLS[t]) return TEX_SYMBOLS[t];
      if (/^(?:max|min|gcd|log|ln|lim|sin|cos|tan|exp|det)$/.test(t)) return `\\${t}`;
      return /^[A-Za-z]{2,}$/.test(t) ? `\\mathrm{${t}}` : t;
    }
    case "msub": case "munder": return `${base(kids[0])}_${group(kids[1])}`;
    case "msup": return `${base(kids[0])}^${group(kids[1])}`;
    case "mover": return /^[¯‾ˉ―]$/.test(kids[1].textContent.trim()) ? `\\overline{${mathToTex(kids[0])}}` : `${base(kids[0])}^${group(kids[1])}`;
    case "msubsup": case "munderover": return `${base(kids[0])}_${group(kids[1])}^${group(kids[2])}`;
    case "mfrac": return node.getAttribute("linethickness") === "0px" ? `{${mathToTex(kids[0])} \\atop ${mathToTex(kids[1])}}` : `\\frac{${mathToTex(kids[0])}}{${mathToTex(kids[1])}}`;
    case "msqrt": return `\\sqrt{${all()}}`;
    case "mroot": return `\\sqrt[${mathToTex(kids[1])}]{${mathToTex(kids[0])}}`;
    case "mspace": return parseFloat(node.getAttribute("width")) > 0.2 ? "\\ " : "";
    case "mtable": return `\\begin{matrix} ${kids.map((r) => [...r.children].map(mathToTex).join(" & ")).join(" \\\\ ")} \\end{matrix}`;
    default: return all();
  }
}

/** ブラウザで全部コピーした問題ページ。返り値：{ doc, target }。問題ページでなければ null */
function readCopiedPage(html) {
  if (!html || !html.includes("task-statement")) return null;
  const doc = new DOMParser().parseFromString(html, "text/html");
  if (!doc.querySelector("#task-statement")) return null;
  for (const k of doc.querySelectorAll(".katex")) {
    const tex = k.querySelector("annotation")?.textContent ?? (k.querySelector("math") ? mathToTex(k.querySelector("math")) : k.textContent);
    k.replaceWith(doc.createTextNode(tex));
  }
  const texts = doc.createTreeWalker(doc.body, 4);
  while (texts.nextNode()) texts.currentNode.data = texts.currentNode.data.replace(/\u00a0/g, " ");
  // どの問題かは、ページの中のリンク（提出・解説・言語の切りかえ）からわかる
  let target = null;
  for (const a of doc.querySelectorAll("a[href]")) {
    const m = /\/contests\/([\w-]+)\/(?:submit\?taskScreenName=([\w-]+)|tasks\/([\w-]+)(?:\/editorial|\?lang=\w+))/.exec(a.getAttribute("href"));
    if (m) { target = { contest: m[1], task: m[2] || m[3] }; break; }
  }
  return { doc, target };
}

/** クリップボードのHTML。取れなければ空 */
async function readClipboardHtml() {
  try {
    const html = require("electron").clipboard?.readHTML?.();
    if (html) return html;
  } catch { /* 下の方法で読む */ }
  try {
    for (const item of await navigator.clipboard.read()) if (item.types.includes("text/html")) return await (await item.getType("text/html")).text();
  } catch { /* 読めないときは、URLを入れてもらう */ }
  return "";
}

// ---------- 問題ノートを作る ----------

/** ファイル名に使えない文字は、よく似た全角文字にする */
function noteName(task, title) {
  const wide = { "\\": "＼", "/": "／", ":": "：", "*": "＊", "?": "？", '"': "”", "<": "＜", ">": "＞", "|": "｜", "#": "＃", "^": "＾", "[": "［", "]": "］" };
  const plain = title.replace(/^[A-Z][a-z]?\d*\s*[-–]\s*/, "").replace(/[\\/:*?"<>|#^[\]]/g, (c) => wide[c]).replace(/\p{Cc}/gu, "");
  return `${task} ${plain}`.trim().slice(0, 120).replace(/[. ]+$/, "");
}

/** 問題文を自分で貼るときのひな形 */
const BLANK_STATEMENT = [
  "ここに問題文を貼る",
  ...[1, 2].flatMap((i) => ["", `## 入力例 ${i}`, "", "```", "", "```", "", `## 出力例 ${i}`, "", "```", "", "```"]),
].join("\n");

function buildNote(p, today, withHints = true) {
  const hints = withHints ? complexityHints(p.statement) : [];
  return [
    "---",
    `url: ${p.url}`,
    `title: ${JSON.stringify(p.title)}`,
    `contest: ${JSON.stringify(p.contestTitle)}`,
    ...(p.timeLimit ? [`time_limit: ${p.timeLimit}`] : []),
    "status: 挑戦中",
    `date: ${today}`,
    "---",
    "",
    "# 問題",
    "",
    p.statement.trim(),
    "",
    "# 考察",
    "",
    ...(hints.length ? ["> [!tip] 計算量の目安", ...hints.map((h) => `> - ${h}`), ""] : []),
    "",
    "## 方針",
    "",
    "- ",
    "",
    "# コード",
    "",
    "```python",
    "",
    "```",
    "",
    "# ふりかえり",
    "",
    "- ",
    "",
  ].join("\n");
}

// ---------- 考察を手伝う ----------

function parseNumber(text) {
  const t = text.replace(/[{}\s]/g, "").replace(/,/g, "").replace(/\*/g, "×");
  const m = /^(?:(\d+)×)?(\d+)\^(\d+)$/.exec(t);
  if (m) return (m[1] ? +m[1] : 1) * Math.pow(+m[2], +m[3]);
  return /^\d+$/.test(t) ? +t : null;
}

/**
 * 制約の「変数 → 上限」を読む。大文字1文字の変数（N, M, Q, H, W…）と |S| だけ。
 * A_i のような値や、サンプルの中は見ない。
 */
function readLimits(statement) {
  const body = statement.split(/^#+\s*(?:入力例|Sample Input)/im)[0].replace(/^(`{3,})[\s\S]*?^\1$/gm, "");
  const text = body
    .replace(/\\(?:leqq|leqslant|leq|le)(?![A-Za-z])|≦/g, "≤").replace(/\\times(?![A-Za-z])/g, "×")
    .replace(/\\[,;:! ]/g, "").replace(/\{,\}/g, "").replace(/\\(?:lvert|rvert|vert)(?![A-Za-z])/g, "|")
    .replace(/[$\\]/g, "").replace(/[ \t]+/g, " ");
  const NUM = "(?:\\d[\\d, ]*×\\s*)?\\d+\\s*\\^\\s*(?:\\{\\s*\\d+\\s*\\}|\\d+)|\\d+(?:, ?\\d{3})*";
  const limits = new Map();
  for (const m of text.matchAll(new RegExp(`≤\\s*([^≤\\n]{1,40}?)\\s*≤\\s*(${NUM})(?!\\s*[×^]|\\d)`, "g"))) {
    const max = parseNumber(m[2]);
    if (max === null) continue;
    for (const v of m[1].split(",").map((x) => x.replace(/\s/g, ""))) {
      if (/^(?:[A-Z]|\|[A-Z]\||[A-Z]×[A-Z])$/.test(v)) limits.set(v, max);
    }
  }
  return limits;
}

function formatNumber(n) {
  if (n < 10000) return String(n);
  const e = Math.floor(Math.log10(n) + 1e-9), k = n / Math.pow(10, e);
  if (Math.abs(k - Math.round(k)) > 1e-9) return n.toLocaleString("en-US");
  return Math.round(k) === 1 ? `10^${e}` : `${Math.round(k)}×10^${e}`;
}

/** 上限から、間に合う計算量のめやすを出す（PyPyで1〜2秒くらいの感覚） */
function complexityFor(v, max) {
  const table = [
    [8, `順列を全部試せる（${v}!）`],
    [20, `bit全探索できる（2^${v}）`],
    [40, `半分に分けて全列挙（2^(${v}/2)）`],
    [100, `${v}^3 は余裕。${v}^4 はぎりぎり`],
    [400, `${v}^3 まで`],
    [5000, `${v}^2 まで`],
    [1e6, `${v} log ${v} まで。${v}^2 は無理`],
    [1e7, `${v} まで（1回なめるだけ）`],
    [1e13, `√${v} か log ${v}。1つずつ数えるのは無理`],
  ];
  const row = table.find(([limit]) => max <= limit);
  return row ? row[1] : `log ${v} か計算式。√${v} でも間に合わない`;
}

function complexityHints(statement) {
  const limits = readLimits(statement);
  const hints = [];
  const done = new Set();
  if (limits.has("H") && limits.has("W")) {
    const cells = limits.get("H") * limits.get("W");
    if (cells <= 1e7) {
      hints.push(`H×W ≤ ${formatNumber(cells)} → マスを全部見て回れる`);
      done.add("H").add("W");
    }
  }
  // 小さすぎる上限（1〜4）は、個数ではなく種類のことが多い
  for (const [v, max] of limits) if (!done.has(v) && max > 4) hints.push(`${v} ≤ ${formatNumber(max)} → ${complexityFor(v, max)}`);
  if (hints.length) hints.push("その文字が個数を表すときの目安。値の大きさなら気にしなくていい");
  return hints;
}

// ---------- コードの字下げ ----------

/** 字下げ1段ぶん。ブロックの中でタブが使われていればタブ、なければ空白4つ */
function indentUnit(code) { return /^\t/m.test(code) ? "\t" : "    "; }

/** Enter を押したあとの行頭の空白を決める。before は行頭からカーソルまで */
function nextIndent(before, unit) {
  const indent = /^[ \t]*/.exec(before)[0];
  const code = before.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, "''").replace(/#.*$/, "").trim();
  if (/[:([{]$/.test(code)) return indent + unit;
  if (/^(?:return|break|continue|pass|raise)\b/.test(code) && !/[,\\]$/.test(code)) return outdent(indent);
  return indent;
}

function outdent(indent) {
  if (!indent || indent.endsWith("\t")) return indent.slice(0, -1);
  const spaces = / *$/.exec(indent)[0].length; // 後ろに続く空白だけを見て、4の倍数まで戻す
  return indent.slice(0, indent.length - (spaces % 4 || 4));
}

/** カーソルが全部 Python のコードブロックの中にあるときだけ、その字下げの単位を返す */
function unitAtCursors(view) {
  const vim = view.cm && view.cm.state && view.cm.state.vim;
  if (view.composing || view.state.readOnly || (vim && !vim.insertMode)) return null;
  const { doc, selection } = view.state;
  const blocks = findPythonBlocks(doc.toString());
  const inside = selection.ranges.map((range) => {
    const from = doc.lineAt(range.from).number - 1, to = doc.lineAt(range.to).number - 1;
    return blocks.find((b) => from > b.start && to < b.end);
  });
  return inside.every(Boolean) ? indentUnit(inside[0].code) : null;
}

function pythonEnter(view) {
  const unit = unitAtCursors(view);
  if (!unit) return false;
  const { state } = view;
  view.dispatch(state.update(state.changeByRange((range) => {
    const line = state.doc.lineAt(range.from);
    const before = line.text.slice(0, range.from - line.from);
    const after = state.sliceDoc(range.to, state.doc.lineAt(range.to).to);
    const indent = nextIndent(before, unit);
    const pair = { "(": ")", "[": "]", "{": "}" }[before.trimEnd().slice(-1)];
    // かっこの間なら、閉じかっこを次の行に送る
    const tail = pair && after.trimStart().startsWith(pair) ? "\n" + /^[ \t]*/.exec(before)[0] : "";
    const spaces = /^[ \t]*/.exec(after)[0].length;
    return {
      changes: { from: range.from, to: range.to + spaces, insert: "\n" + indent + tail },
      range: EditorSelection.cursor(range.from + 1 + indent.length),
    };
  }), { scrollIntoView: true, userEvent: "input" }));
  return true;
}

/** 行頭の空白の中なら、1段ぶんまとめて消す */
function pythonBackspace(view) {
  const unit = unitAtCursors(view);
  if (!unit) return false;
  const { state } = view;
  const befores = state.selection.ranges.map((range) => {
    const line = state.doc.lineAt(range.from);
    return range.empty ? line.text.slice(0, range.from - line.from) : "";
  });
  if (!befores.every((b) => b.length > 1 && /^[ \t]+$/.test(b))) return false;
  view.dispatch(state.update(state.changeByRange((range) => {
    const line = state.doc.lineAt(range.from);
    const keep = outdent(line.text.slice(0, range.from - line.from)).length;
    return { changes: { from: line.from + keep, to: range.from }, range: EditorSelection.cursor(line.from + keep) };
  }), { scrollIntoView: true, userEvent: "delete.backward" }));
  return true;
}

// ---------- サンプルをテストする ----------

/** 「入力例 1」「出力例 1」の見出しの下にあるコードブロックを組にする */
function readSamples(text) {
  const lines = text.split(/\r?\n/);
  const found = new Map();
  let want = null, fence = null, body = [];
  for (const line of lines) {
    if (fence) {
      if (line.startsWith(fence) && !line.slice(fence.length).replace(new RegExp(`^\\${fence[0]}+`), "").trim()) {
        if (want) {
          const s = found.get(want.key) || { name: want.key };
          if (s[want.kind] === undefined) s[want.kind] = body.join("\n") + (body.length ? "\n" : "");
          found.set(want.key, s);
        }
        want = null; fence = null; body = [];
      } else body.push(line);
      continue;
    }
    const open = /^(`{3,}|~{3,})/.exec(line);
    if (open) { fence = open[1]; body = []; continue; }
    const h = /^#{1,6}\s*(.+?)\s*$/.exec(line);
    if (h) {
      const m = /^(入力例|出力例|Sample Input|Sample Output)\s*(.*)$/i.exec(h[1]);
      want = m ? { kind: /^(入力例|Sample Input)$/i.test(m[1]) ? "input" : "output", key: m[2] || "1" } : null;
    }
  }
  return [...found.values()].filter((s) => s.input !== undefined);
}

/** 空白のちがいは無視。小数の答えは誤差 1e-6 まで許す */
function sameOutput(actual, expected) {
  const a = actual.split(/\s+/).filter(Boolean), b = expected.split(/\s+/).filter(Boolean);
  if (a.length !== b.length) return false;
  const number = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;
  return a.every((x, i) => {
    if (x === b[i]) return true;
    if (!/\./.test(b[i]) || !number.test(x) || !number.test(b[i])) return false;
    return Math.abs(+x - +b[i]) <= 1e-6 * Math.max(1, Math.abs(+b[i]));
  });
}

function runProcess(cmd, args, input, timeoutMs, onChild) {
  return new Promise((resolve) => {
    const started = Date.now();
    const out = [], err = [];
    let size = 0, timedOut = false, tooLong = false;
    const child = require("child_process").spawn(cmd, args, {
      windowsHide: true, env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" },
    });
    if (onChild) onChild(child);
    const timer = window.setTimeout(() => { timedOut = true; child.kill(); }, timeoutMs);
    const collect = (list) => (d) => {
      size += d.length;
      if (size > 5e6) { tooLong = true; child.kill(); } else list.push(d);
    };
    child.stdout.on("data", collect(out));
    child.stderr.on("data", collect(err));
    child.stdin.on("error", () => {}); // 入力を読まずに終わるコードもある
    child.once("error", (e) => { window.clearTimeout(timer); resolve({ failed: e.message }); });
    child.once("close", (code) => {
      window.clearTimeout(timer);
      resolve({ code, timedOut, tooLong, ms: Date.now() - started, stdout: Buffer.concat(out).toString("utf8"), stderr: Buffer.concat(err).toString("utf8") });
    });
    child.stdin.end(input);
  });
}

async function findPython(chosen) {
  const candidates = chosen ? [[chosen, []]]
    : obsidian.Platform.isWin ? [["py", ["-3"]], ["python", []], ["python3", []]]
    // Macのアプリからは、Homebrewなどで入れたPythonが名前だけでは見つからない
    : obsidian.Platform.isMacOS ? [["/opt/homebrew/bin/python3", []], ["/usr/local/bin/python3", []], ["python3", []]]
    : [["python3", []], ["python", []]];
  for (const [cmd, args] of candidates) {
    const r = await runProcess(cmd, [...args, "-c", "import sys; print(sys.version_info[0]); print(sys.executable)"], "", 10000);
    const [version, exe] = (r.stdout || "").trim().split(/\r?\n/);
    // ランチャー経由だと途中で止めにくいので、python本体を直接使う
    if (r.code === 0 && version === "3" && exe) return exe;
  }
  throw new Error(chosen ? `設定のPythonを動かせませんでした：${chosen}` : "Python 3が見つかりません。設定の「Pythonの場所」に、Pythonの場所を入れてください");
}

/** エラーの行番号を読みやすくする */
function readableError(stderr) {
  const text = stderr.replace(/\r/g, "").replace(/^\s*File "[^"\n]*main\.py", line (\d+)/gm, "  コードの$1行目").trim();
  const missing = /ModuleNotFoundError: No module named '(\w+)'/.exec(text);
  const pip = missing && { sortedcontainers: "sortedcontainers", atcoder: "ac-library-python", numpy: "numpy", numba: "numba", networkx: "networkx", scipy: "scipy", more_itertools: "more-itertools" }[missing[1]];
  return pip ? `${text}\n\nこのPCに ${missing[1]} が入っていないようです。ターミナルで pip install ${pip} をすると使えます` : text;
}

// ---------- 入力の形を読む ----------

/** 「入力」の見出しの下にある、入力形式のコードブロック */
function readFormat(text) {
  const m = /^#{1,6}\s*(?:入力|入力形式|Input|Input Format)[ \t]*\r?\n(?:(?!#{1,6}\s)(?!`{3}).*\r?\n)*?(`{3,})[^\n]*\n([\s\S]*?)\n\1/im.exec(text);
  return m ? m[2].replace(/\r/g, "") : "";
}

const isNumber = (v) => /^[-+]?\d+(?:\.\d+)?$/.test(v);
/** 文字列として扱う値か。S は数字だけでも文字列のことがあるので、問題文に「文字列」があるかも見る */
const isText = (name, v, strings) => !isNumber(v) || /^0\d/.test(v) || (name === "S" && strings);

/**
 * 入力形式と入力例を1行ずつ見くらべて、かたまりに分ける。
 * - line：1行。values（1つずつの値）のあとに、list（A_1 … A_N）が続くことがある
 * - rows：縦に続く行。shape は matrix（表・マス目）、column（1行に1つ）、columns（A_i B_i）、mixed（それ以外）
 */
function walkInput(format, input) {
  const nonEmpty = (t) => t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const form = nonEmpty(format), data = nonEmpty(input);
  const words = (l) => l.split(/\s+/);
  const parse = (l = "") => [...l.matchAll(/([A-Za-z]+'*)(?:_(\{[^}]*\}|(?:[A-Za-z]|\d+))|((?:\[[^\]]*\])+))?/g)] // A_{i,j} と A[i][j] の2通りの書き方がある
    .map((m) => ({ name: m[1], sub: (m[2] || (m[3] || "").replace(/\]\[/g, ",")).replace(/[{}[\]\s]/g, "") }));
  const namesOf = (l) => parse(l).map((p) => p.name).join();
  const isDots = (l) => l !== undefined && /^(?:⋮|:|：|…|\.{3}|\s)+$/.test(l);
  const hasDots = (l) => /…|⋯|\.{3}/.test(l);
  const glued = (l) => /^[A-Za-z]+(?:_(?:\{[^}]*\}|\w)|(?:\[[^\]]*\])+)[A-Za-z]/.test(l); // S_{1,1}S_{1,2}… のように、すきまなく並ぶ
  const env = {};
  const size = (sub = "") => {
    const m = /^(?:(\d+)|([A-Za-z]))([+-]\d+)?$/.exec(sub.split(",")[0]);
    const base = m && (m[1] !== undefined ? +m[1] : env[m[2]]);
    return Number.isFinite(base) ? base + Number(m[3] || 0) : null;
  };
  const found = [];
  for (let i = 0, j = 0; i < form.length && j < data.length;) {
    const parts = parse(form[i]);
    const dots = isDots(form[i + 1]) ? i + 1 : isDots(form[i + 2]) && namesOf(form[i + 1]) === namesOf(form[i]) ? i + 2 : -1;
    // 同じ名前が並び始めるところ。その前は N のような1つの値
    const lead = parts.findIndex((p, k) => parts[k + 1] && p.name === parts[k + 1].name);

    if (dots > 0 && parts.length && parts[0].sub) {
      const left = data.length - j;
      const first = parts[0].sub, last = (parse(form[dots + 1])[0] || { sub: "" }).sub;
      const from = size(first), to = size(last);
      let count = from !== null && to !== null ? to - from + 1 : left - Math.max(0, form.length - dots - 2);
      if (count < 1 || count > left) count = left;
      const body = data.slice(j, j + count).map(words);
      const shape = lead === 0 && hasDots(form[i]) ? "matrix"
        : parts.length === 1 && body.every((c) => c.length === 1) ? "column"
        : parts.length > 1 && lead < 0 && body.every((c) => c.length === parts.length) ? "columns" : "mixed";
      found.push({ kind: "rows", shape, parts, lead, body, glued: glued(form[i]), first: first.split(",")[0], last: last.split(",")[0] });
      i = dots + 2;
      j += count;
      continue;
    }

    const cells = words(data[j]);
    const values = parts.slice(0, lead < 0 ? parts.length : lead).map((p, k) => ({ name: p.name, label: p.name + p.sub, cell: cells[k] }));
    for (const v of values) if (v.cell !== undefined && v.label === v.name) env[v.name] = Number(v.cell);
    const list = lead >= 0 && parts.slice(lead).every((p) => p.name === parts[lead].name)
      ? { name: parts[lead].name, first: parts[lead].sub, cells: cells.slice(lead), glued: glued(form[i]) } : null;
    found.push({ kind: "line", values, list, unread: lead >= 0 && !list });
    i += 1;
    j += 1;
  }
  return found;
}

// ---------- 入力を受け取るコードを作る ----------

const UNREAD = "# ここから先の入力は、自分で書いてください";

/** 入力形式から、Pythonの受け取りコードを作る。数か文字列かは、全部の入力例を見て決める */
function inputCode(format, inputs, strings = false) {
  const walks = inputs.map((input) => walkInput(format, input));
  const blocks = walks.reduce((a, b) => (b.length > a.length ? b : a), []);
  const safe = (name) => {
    const plain = name.replace(/'/g, "_").replace(/\W/g, "");
    return /^(?:and|as|assert|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield|None|True|False|input|int|list|map|range)$/.test(plain) ? plain + "_" : plain;
  };
  /** 同じ場所の値を全部の入力例から集めて、int / float / str を決める */
  const typeOf = (name, cells) => (!cells.length || cells.some((v) => isText(name, v, strings)) ? "str" : cells.some((v) => v.includes(".")) ? "float" : "int");
  const gather = (at, pick) => walks.flatMap((w) => (w[at] ? pick(w[at]) : [])).filter((v) => v !== undefined);
  const split = (type) => (type === "str" ? "input().split()" : `map(${type}, input().split())`);
  const asList = (type) => (type === "str" ? "input().split()" : `list(map(${type}, input().split()))`);
  const known = new Set();
  const out = [];

  for (const [at, b] of blocks.entries()) {
    if (b.kind === "line") {
      if (b.unread || (!b.values.length && !b.list)) return [...out, UNREAD].join("\n");
      const names = b.values.map((v) => safe(v.label));
      const types = b.values.map((v, k) => typeOf(v.name, gather(at, (x) => [x.values[k]?.cell])));
      names.forEach((n, k) => { if (types[k] === "int") known.add(n); });
      if (b.list) {
        const cells = gather(at, (x) => x.list?.cells || []), name = safe(b.list.name);
        const type = typeOf(b.list.name, cells);
        if (!names.length) out.push(b.list.glued ? `${name} = input()` : `${name} = ${asList(type)}`);
        else if ([...types, type].every((t) => t === type)) out.push(`${[...names, `*${name}`].join(", ")} = ${split(type)}`);
        else {
          out.push(`${[...names, `*${name}`].join(", ")} = input().split()`);
          names.forEach((n, k) => { if (types[k] !== "str") out.push(`${n} = ${types[k]}(${n})`); });
          if (type !== "str") out.push(`${name} = list(map(${type}, ${name}))`);
        }
      } else if (names.length === 1) out.push(`${names[0]} = ${types[0] === "str" ? "input()" : `${types[0]}(input())`}`);
      else if (types.every((t) => t === types[0])) out.push(`${names.join(", ")} = ${split(types[0])}`);
      else {
        out.push(`${names.join(", ")} = input().split()`);
        names.forEach((n, k) => { if (types[k] !== "str") out.push(`${n} = ${types[k]}(${n})`); });
      }
      continue;
    }

    const count = rowCount(b.first, b.last, known);
    if (count === null) return [...out, UNREAD].join("\n");
    const loop = `for _ in range(${count})`;
    const names = b.parts.map((p) => safe(p.name));
    const cells = gather(at, (x) => (x.body || []).flat());
    const type = typeOf(b.parts[0].name, cells);
    if (b.shape === "column") out.push(`${names[0]} = [${type === "str" ? "input()" : `${type}(input())`} ${loop}]`);
    else if (b.shape === "matrix") {
      const whole = b.glued || b.body.every((c) => c.length === 1 && type === "str");
      out.push(`${names[0]} = [${whole ? "input()" : asList(type)} ${loop}]`);
    } else if (b.shape === "columns") {
      const joined = names.every((n) => n.length === 1) ? names.join("") : names.join("_");
      const mixed = type === "str" && b.body[0].some((v) => isNumber(v));
      out.push(`${joined} = [${asList(type)} ${loop}]  # ${joined}[i] は ${names.join(", ")} の順${mixed ? "。数は int() で直す" : ""}`);
    } else if (/^(?:case|test|testcase)$/i.test(b.parts[0].name)) {
      out.push(`${loop}:`, "    # 1ケースぶんの入力と答えを、ここに書く", "    pass");
    } else if (b.lead === 1 && type === "int") {
      out.push(`${safe(b.parts[1].name)} = [list(map(int, input().split()))[1:] ${loop}]  # 先頭の ${names[0]} は除いてある`);
    } else out.push(`${names[0]} = [${asList(type)} ${loop}]`);
  }
  return out.join("\n");
}

/** 「1 から N まで」「0 から N-1 まで」のような番号から、行の数の式を作る。わからなければ null */
function rowCount(first, last, known) {
  const m = /^(?:(\d+)|([A-Za-z]+))([+-]\d+)?$/.exec(last);
  if (!m || !/^\d+$/.test(first) || (m[2] && !known.has(m[2]))) return null;
  const add = Number(m[3] || 0) + 1 - Number(first) + Number(m[1] || 0);
  if (!m[2]) return String(add);
  return add === 0 ? m[2] : `${m[2]} ${add > 0 ? "+" : "-"} ${Math.abs(add)}`;
}

/** 受け取りコードを、コードの上のほう（import のあと）に入れる */
function addInputCode(code, added) {
  const lines = code.split("\n");
  let at = 0;
  lines.forEach((l, i) => { if (/^(?:import|from)\s/.test(l)) at = i + 1; });
  const before = lines.slice(0, at).join("\n"), after = lines.slice(at).join("\n").replace(/^\n+/, "");
  return [before, added, after].filter((t) => t.trim()).join("\n\n") + (after.trim() ? "" : "\n");
}

// ---------- 短縮入力 ----------

const DEFAULT_SNIPPETS = [
  "ii = int(input())",
  "mi = map(int, input().split())",
  "li = list(map(int, input().split()))",
  "si = input().split()",
  "lli = [list(map(int, input().split())) for _ in range($0)]",
].join("\n");

/** 設定の「短い言葉 = 広げたあと」を読む */
function readSnippets(text) {
  return new Map(text.split("\n").map((l) => /^\s*([A-Za-z_]\w*)\s*=\s*(.*\S)\s*$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2]]));
}

/** Tab を押したとき、カーソルの直前が短縮入力なら広げる。$0 があれば、そこにカーソルを置く */
function expandSnippet(view, snippets) {
  const range = view.state.selection.main;
  if (view.state.selection.ranges.length > 1 || !range.empty || !unitAtCursors(view)) return false;
  const line = view.state.doc.lineAt(range.from);
  const before = line.text.slice(0, range.from - line.from), after = line.text.slice(range.from - line.from);
  const m = /(?:^|[^\w.])([A-Za-z_]\w*)$/.exec(before);
  const full = m && !/^\w/.test(after) ? snippets.get(m[1]) : undefined;
  if (full === undefined) return false;
  const from = range.from - m[1].length, at = full.indexOf("$0"), text = full.replace("$0", "");
  view.dispatch({ changes: { from, to: range.from, insert: text }, selection: { anchor: from + (at < 0 ? text.length : at) }, scrollIntoView: true, userEvent: "input.complete" });
  return true;
}

// ---------- グラフとマス目を描く ----------

const MAX_VERTICES = 30, MAX_EDGES = 60, MAX_GRID = 15, MAX_FIGURES = 3;

/**
 * 入力例から、グラフかマス目を読み取る。どちらでもなければ null
 * graph：{ n, first, edges: [{ a, b, w }], directed }、grid：{ rows, cut }
 */
function readFigure(format, input, text) {
  const blocks = walkInput(format, input);
  const isInt = (v) => /^\d+$/.test(v);

  const grid = blocks.find((b) => b.kind === "rows" && (b.shape === "matrix" || (b.shape === "column" && b.body.every(([v]) => !isNumber(v)))));
  if (grid) {
    const rows = grid.body.map((c) => (c.length === 1 ? [...c[0]] : c));
    const same = rows[0].length > 1 && rows.every((r) => r.length === rows[0].length);
    // S_1 … S_N は、ただの文字列の並びのこともある。マス目らしい文字があるときだけにする
    if (same && (grid.shape === "matrix" || rows.flat().some((v) => v === "." || v === "#"))) {
      return { type: "grid", rows: rows.slice(0, MAX_GRID).map((r) => r.slice(0, MAX_GRID)), cut: rows.length > MAX_GRID || rows[0].length > MAX_GRID };
    }
  }

  // 頂点や道の話でなければ、数の組が並んでいてもグラフとはみなさない
  if (!/頂点|グラフ|根付き木|都市|道路|橋|島|駅|友達|知り合い|つな(?:ぐ|い|が)|結(?:ぶ|び|ん)|vertex|vertices|graph/i.test(text)) return null;
  const values = blocks.filter((b) => b.kind === "line").flatMap((b) => b.values).filter((v) => v.cell !== undefined && isInt(v.cell));
  const count = values.find((v) => v.label === "N" || v.label === "V") || values[0];
  if (!count) return null;
  const n = Number(count.cell);
  const undirected = /無向|双方向/.test(text);

  // P_2 P_3 … P_N：それぞれの親が並ぶ木
  const parents = blocks.find((b) => b.kind === "line" && b.list && b.list.first === "2" && b.list.cells.length === n - 1);
  if (parents && parents.list.cells.every((v) => isInt(v) && +v >= 1 && +v <= n)) {
    return { type: "graph", n, first: 1, edges: parents.list.cells.map((v, k) => ({ a: +v, b: k + 2, w: "" })), directed: false };
  }

  const pairs = blocks.find((b) => b.kind === "rows" && b.shape === "columns" && b.parts.length <= 3 && !/^[lr]$/i.test(b.parts[0].name));
  // 辺が0本の例では、辺の行がない。入力形式に「u_1 v_1」と「⋮」があれば、点だけのグラフとして描く
  if (!pairs && values.some((v) => v.cell === "0") && blocks.every((b) => b.kind === "line") && /^\s*[A-Za-z]+_1\s+[A-Za-z]+_1(?:\s+[A-Za-z]+_1)?\s*$/m.test(format) && /⋮/.test(format)) {
    return { type: "graph", n, first: 1, edges: [], directed: false };
  }
  if (!pairs || !pairs.body.every((c) => c.every(isInt))) return null;
  const edges = pairs.body.map(([a, b, w = ""]) => ({ a: +a, b: +b, w }));
  const ends = edges.flatMap((e) => [e.a, e.b]);
  const first = Math.min(...ends) === 0 ? 0 : 1;
  if (Math.max(...ends) > n - 1 + first) return null;
  return { type: "graph", n, first, edges, directed: !undirected && /有向|一方通行|から(?:頂点|都市|島)[^。\n]{0,20}(?:へ|に)(?:の|向|移動)/.test(text) };
}

/** 頂点の置き場所を決める。返り値：[{ x, y }]（0番目から） */
function layoutGraph(n, edges) {
  const next = Array.from({ length: n }, () => new Set());
  for (const { a, b } of edges) if (a !== b) { next[a].add(b); next[b].add(a); }
  const at = Array(n), seen = Array(n).fill(false), alone = [];
  let left = 0;
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    const group = [s];
    seen[s] = true;
    for (const v of group) for (const u of next[v]) if (!seen[u]) { seen[u] = true; group.push(u); }
    if (group.length === 1) { alone.push(s); continue; }
    const size = group.reduce((t, v) => t + next[v].size, 0) / 2;
    const spots = size === group.length - 1 ? layoutTree(s, next) : layoutSpring(group, next);
    const xs = group.map((v) => spots.get(v).x), ys = group.map((v) => spots.get(v).y);
    for (const v of group) at[v] = { x: spots.get(v).x - Math.min(...xs) + left, y: spots.get(v).y - Math.min(...ys) };
    left += Math.max(...xs) - Math.min(...xs) + 110;
  }
  alone.forEach((v, k) => { at[v] = { x: left + (k % 5) * 80, y: Math.floor(k / 5) * 80 }; });
  return at;
}

/** 木は、根を上にして下へ枝分かれさせる */
function layoutTree(root, next) {
  const spots = new Map();
  let leaf = 0;
  const place = (v, parent, depth) => {
    const children = [...next[v]].filter((u) => u !== parent).sort((a, b) => a - b);
    const xs = children.map((u) => place(u, v, depth + 1));
    const x = xs.length ? (xs[0] + xs[xs.length - 1]) / 2 : leaf++ * 80;
    spots.set(v, { x, y: depth * 95 });
    return x;
  };
  place(root, -1, 0);
  return spots;
}

/** 輪のあるグラフは、置き方を何通りか試して、線の交差と重なりがいちばん少ないものを選ぶ */
function layoutSpring(group, next) {
  const size = group.length, index = new Map(group.map((v, k) => [v, k]));
  const lines = group.flatMap((v) => [...next[v]].filter((u) => u > v).map((u) => [index.get(v), index.get(u)]));
  let seed = 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // 何度描いても同じ図になるようにする
  let best = null, bestScore = Infinity;
  for (let round = 0; round < 24; round++) {
    const order = group.map((_, k) => k);
    if (round) for (let k = size - 1; k > 0; k--) { const r = Math.floor(random() * (k + 1)); [order[k], order[r]] = [order[r], order[k]]; }
    const radius = Math.max(70, (size * 90) / (2 * Math.PI));
    let p = order.map((o) => ({ x: radius * Math.sin((2 * Math.PI * o) / size), y: -radius * Math.cos((2 * Math.PI * o) / size) }));
    if (round % 2) p = spring(p, lines);
    const score = crowding(p, lines);
    if (score < bestScore) { best = p; bestScore = score; }
  }
  return new Map(group.map((v, k) => [v, best[k]]));
}

/** 頂点どうしは離し、線でつながった頂点は近づける */
function spring(start, lines) {
  const p = start.map((q) => ({ ...q })), ideal = 120;
  for (let step = 0; step < 300; step++) {
    const force = p.map(() => ({ x: 0, y: 0 }));
    const push = (i, j, strength) => {
      const dx = p[i].x - p[j].x, dy = p[i].y - p[j].y, d = Math.max(1, Math.hypot(dx, dy)), f = strength(d) / d;
      force[i].x += dx * f; force[i].y += dy * f; force[j].x -= dx * f; force[j].y -= dy * f;
    };
    for (let i = 0; i < p.length; i++) for (let j = 0; j < i; j++) push(i, j, (d) => (ideal * ideal) / d);
    for (const [i, j] of lines) push(i, j, (d) => -(d * d) / ideal);
    const limit = 40 * (1 - step / 300) + 0.5;
    p.forEach((q, i) => { const d = Math.max(1e-9, Math.hypot(force[i].x, force[i].y)), m = Math.min(d, limit) / d; q.x += force[i].x * m; q.y += force[i].y * m; });
  }
  return p;
}

/** 見にくさの点数。線の交差、線が頂点の上を通ること、頂点どうしの近さを数える */
function crowding(p, lines) {
  const side = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  let score = 0;
  lines.forEach(([a, b], k) => {
    for (const [c, d] of lines.slice(0, k)) {
      if (a === c || a === d || b === c || b === d) continue;
      if (side(p[a], p[b], p[c]) * side(p[a], p[b], p[d]) < 0 && side(p[c], p[d], p[a]) * side(p[c], p[d], p[b]) < 0) score += 10;
    }
    const length = Math.hypot(p[b].x - p[a].x, p[b].y - p[a].y);
    score += length / 400;
    p.forEach((q, v) => {
      if (v === a || v === b) return;
      const t = Math.min(1, Math.max(0, ((q.x - p[a].x) * (p[b].x - p[a].x) + (q.y - p[a].y) * (p[b].y - p[a].y)) / (length * length || 1)));
      if (Math.hypot(q.x - p[a].x - t * (p[b].x - p[a].x), q.y - p[a].y - t * (p[b].y - p[a].y)) < 34) score += 25;
    });
  });
  p.forEach((q, i) => p.slice(0, i).forEach((r) => { if (Math.hypot(q.x - r.x, q.y - r.y) < 64) score += 40; }));
  return score;
}

/** 図形のまんなかに、その図形の中身として文字を入れる */
function putText(ea, holder, value, size) {
  Object.assign(ea.style, { fontSize: size });
  const id = ea.addText(0, 0, value, { textAlign: "center", textVerticalAlign: "middle" });
  const text = ea.getElement(id), box = ea.getElement(holder);
  const center = box.type === "arrow" ? [box.x + box.points[1][0] / 2, box.y + box.points[1][1] / 2] : [box.x + box.width / 2, box.y + box.height / 2];
  Object.assign(text, { x: center[0] - text.width / 2, y: center[1] - text.height / 2, containerId: holder });
  box.boundElements = [...(box.boundElements || []), { type: "text", id }];
  return id;
}

/** 丸と線で描く。線は丸につないであるので、丸を動かすとついてくる */
function drawGraph(ea, { n, first, edges, directed }, top) {
  const SIZE = 48;
  const pairs = edges.filter((e) => e.a !== e.b).map((e) => ({ a: e.a - first, b: e.b - first }));
  const spots = layoutGraph(n, pairs);
  // 線のまんなかに重みの数字や矢印を入れても、線が見えるくらいまで間を広げる
  Object.assign(ea.style, { fontSize: 16 });
  const label = Math.max(0, ...edges.map((e) => (e.w ? ea.measureText(e.w).width + 60 : 0)));
  const shortest = Math.min(...pairs.map(({ a, b }) => Math.hypot(spots[a].x - spots[b].x, spots[a].y - spots[b].y)));
  const scale = Math.max(1, (SIZE + 30 + label + (directed ? 30 : 0)) / shortest);
  const at = spots.map((p) => ({ x: p.x * scale, y: p.y * scale }));
  const circles = at.map(({ x, y }, v) => {
    const id = ea.addEllipse(x, y + top, SIZE, SIZE);
    putText(ea, id, String(v + first), 20);
    return id;
  });
  const drawn = new Set();
  for (const { a, b, w } of edges) {
    const key = directed ? `${a}>${b}` : [a, b].sort().join("-");
    if (a === b || drawn.has(key)) continue; // 自分への線と、同じ線の2本目は描かない
    drawn.add(key);
    const line = ea.connectObjects(circles[a - first], null, circles[b - first], null, { numberOfPoints: 0, startArrowHead: null, endArrowHead: directed ? "arrow" : null });
    if (w) putText(ea, line, w, 16);
  }
  return Math.max(...at.map((p) => p.y)) + SIZE;
}

/** マス目は、上から書きこみやすいように全体を1つのまとまりにする */
function drawGrid(ea, { rows }, top) {
  const SIZE = 48, ids = [];
  const label = (value, x, y) => {
    Object.assign(ea.style, { fontSize: 14, strokeColor: "#868e96" });
    const id = ea.addText(0, 0, value), t = ea.getElement(id);
    Object.assign(t, { x: x - t.width / 2, y: y - t.height / 2 });
    Object.assign(ea.style, { strokeColor: "#000000" });
    ids.push(id);
  };
  rows[0].forEach((_, c) => label(String(c), (c + 0.5) * SIZE, top + 8));
  rows.forEach((row, r) => {
    const y = top + 20 + r * SIZE;
    label(String(r), -14, y + SIZE / 2);
    row.forEach((value, c) => {
      Object.assign(ea.style, { backgroundColor: value === "#" ? "#ced4da" : "transparent", fillStyle: "solid" });
      const box = ea.addRect(c * SIZE, y, SIZE, SIZE);
      Object.assign(ea.style, { backgroundColor: "transparent" });
      ids.push(box);
      if (value !== ".") ids.push(putText(ea, box, value, 20));
    });
  });
  ea.addToGroup(ids);
  return 20 + rows.length * SIZE;
}

/** 入力例を上から順に、1枚の図に並べる */
function drawFigures(ea, figures) {
  let top = 0;
  for (const { name, figure } of figures) {
    Object.assign(ea.style, { fontSize: 16, strokeColor: "#868e96" });
    ea.addText(0, top, `入力例 ${name}`);
    Object.assign(ea.style, { strokeColor: "#000000" });
    top += 40;
    top += (figure.type === "grid" ? drawGrid : drawGraph)(ea, figure, top) + 60;
  }
}

/** ノートの入力例から、描けるグラフやマス目を集める。大きすぎるものは省く */
function readFigures(text) {
  const format = readFormat(text);
  if (!format) return [];
  return readSamples(text).map((s) => ({ name: s.name, figure: readFigure(format, s.input, text) }))
    .filter(({ figure: f }) => f && (f.type === "grid" || (f.n <= MAX_VERTICES && f.edges.length <= MAX_EDGES))).slice(0, MAX_FIGURES);
}

/** 図を入れる行。「方針」の見出しの前。なければ null */
function findPlanLine(text) {
  const at = text.split(/\r?\n/).findIndex((l) => /^#{1,6}\s*方針/.test(l));
  return at < 0 ? null : at;
}

// ---------- 結果の記録と集計 ----------

const REVIEW_DAYS = 7; // 解説を見て解いた問題を、何日後に復習に出すか
const WEEKS = 12;

function addDays(date, days) {
  const [y, m, d] = date.split("-").map(Number);
  return localDate(new Date(y, m - 1, d + days));
}

function asDate(value) {
  const m = /^\d{4}-\d{2}-\d{2}/.exec(String(value ?? ""));
  return m ? m[0] : "";
}

/** ボタンを押したときの、プロパティの変え方。復習で解けたものは、初めから自力のものと分けておく */
function applyResult(fm, result, today) {
  const before = asDate(fm.solved);
  if (result === "あとで") {
    fm.status = "あとで";
    delete fm.solved;
    delete fm.review;
    return fm;
  }
  const again = result === "自力AC" && /^(?:解説AC|復習AC)$/.test(fm.status) && before && before < today;
  fm.status = again ? "復習AC" : result;
  if (!before) fm.solved = today;
  if (result === "解説AC") fm.review = addDays(today, REVIEW_DAYS);
  else delete fm.review;
  return fm;
}

/** 「ABC C」のような、問題の種類 */
function problemKind(contest, task) {
  const type = /^(abc|arc|agc)\d+$/i.exec(contest);
  const id = /_([a-z]+|\d+)$/i.exec(task);
  if (!type || !id) return "その他";
  const letter = /^\d+$/.test(id[1]) ? String.fromCharCode(64 + Number(id[1])) : id[1]; // 昔の問題は abc001_1 の形
  return `${type[1].toUpperCase()} ${letter.length === 1 ? letter.toUpperCase() : letter[0].toUpperCase() + letter.slice(1)}`;
}

/** 集計画面に出す数字を、全部ここで計算する。problems: [{ contest, task, title, status, solved, review, file }] */
function summarize(problems, today) {
  const STATE = { 自力AC: "self", AC: "self", 復習AC: "reviewed", 解説AC: "helped" };
  const list = problems.map((p) => ({ ...p, state: STATE[p.status] || "open", kind: problemKind(p.contest, p.task) }));
  const solved = list.filter((p) => p.state !== "open");
  const perDay = new Map();
  for (const p of solved) if (p.solved) perDay.set(p.solved, (perDay.get(p.solved) || 0) + 1);

  const kinds = new Map();
  for (const p of list) {
    const row = kinds.get(p.kind) || { kind: p.kind, self: 0, reviewed: 0, helped: 0, open: 0 };
    row[p.state] += 1;
    kinds.set(p.kind, row);
  }
  const order = (k) => (k === "その他" ? "~" : k.replace(/^ABC/, "1").replace(/^ARC/, "2").replace(/^AGC/, "3"));

  const [y, m, d] = today.split("-").map(Number);
  const weekday = (new Date(y, m - 1, d).getDay() + 6) % 7; // 月曜はじまり
  const start = addDays(today, -weekday - (WEEKS - 1) * 7);
  const days = Array.from({ length: (WEEKS - 1) * 7 + weekday + 1 }, (_, k) => { const date = addDays(start, k); return { date, count: perDay.get(date) || 0 }; });

  const byDate = (key) => (a, b) => (a[key] || "").localeCompare(b[key] || "");
  return {
    total: solved.length,
    self: solved.filter((p) => p.state === "self").length,
    week: solved.filter((p) => p.solved && p.solved > addDays(today, -7) && p.solved <= today).length,
    days,
    kinds: [...kinds.values()].sort((a, b) => order(a.kind).localeCompare(order(b.kind))),
    due: list.filter((p) => p.state === "helped" && p.review && p.review <= today).sort(byDate("review")),
    later: list.filter((p) => p.state === "helped" && p.review && p.review > today).sort(byDate("review")),
    open: list.filter((p) => p.state === "open"),
  };
}

function shortDate(date) { const [, m, d] = date.split("-").map(Number); return `${m}/${d}`; }

// ---------- プラグイン本体 ----------

/** 問題ページの下にも提出フォームがある */
function pageUrl(task, page) {
  const path = page === "submit" ? `submit?taskScreenName=${task.task}` : `tasks/${task.task}`;
  return `https://atcoder.jp/contests/${task.contest}/${path}`;
}

function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

class ProblemNotesPlugin extends obsidian.Plugin {
  async onload() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    this.running = null;
    this.results = null; // { path, items, limit }

    this.registerView(PANEL, (leaf) => new ProblemPanel(leaf, this));
    this.statsBlocks = new Set();
    this.registerMarkdownCodeBlockProcessor(STATS, (source, el, context) => { context.addChild(new StatsBlock(el, this)); });

    const command = (id, name, run) => this.addCommand({ id, name, callback: () => this.attempt(run) });
    command("import-problem", "URLから問題を取り込む", () => this.askProblem("import"));
    command("create-blank-note", "問題文を自分で貼るノートを作る", () => this.askProblem("blank"));
    command("handwriting", "手書きノートを作る", () => this.addHandwriting());
    command("side-by-side", "問題文とコードを並べる・戻す", () => this.toggleSideBySide());
    command("draw-figure", "グラフやマス目を描く", () => this.addFigure());
    command("write-input", "入力を受け取るコードを書く", () => this.writeInput());
    command("test-samples", "サンプルをまとめてテスト", () => this.test());
    command("copy-and-open", "コードをコピーしてAtCoderを開く", () => this.copyAndOpen());
    for (const [id, result] of [["record-solved", "自力AC"], ["record-helped", "解説AC"], ["record-later", "あとで"]]) command(id, `結果を記録：${result}`, () => this.record(result));
    command("open-stats", "集計ノートを開く", () => this.openStats());
    command("open-panel", "パネルを開く", () => this.openPanel());
    this.addRibbonIcon(ICON, "Problem Notes for AtCoder", () => this.attempt(() => this.openPanel()));
    this.addSettingTab(new ProblemNotesSettings(this.app, this));

    const whenOn = (run) => (view) => this.settings.autoIndent && run(view);
    this.registerEditorExtension(Prec.high(keymap.of([
      { key: "Enter", run: whenOn(pythonEnter) },
      { key: "Backspace", run: whenOn(pythonBackspace) },
    ])));
    this.registerEditorExtension(Prec.highest(keymap.of([
      { key: "Tab", run: (view) => expandSnippet(view, readSnippets(this.settings.snippets ?? DEFAULT_SNIPPETS)) },
    ])));

    this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.refreshPanel()));
    this.registerEvent(this.app.workspace.on("file-open", () => this.refreshPanel()));
    this.registerEvent(this.app.workspace.on("layout-change", () => { if (this.isSplit() !== this.shownSplit) this.refreshPanel(); }));
    const refreshStats = obsidian.debounce(() => this.refreshStats(), 500, true);
    this.registerEvent(this.app.metadataCache.on("changed", (file, data, cache) => {
      refreshStats();
      // 打つたびにパネルを作り直さないよう、結果が変わったときだけにする
      if (this.currentNote()?.file.path === file.path && cache.frontmatter?.status !== this.shownStatus) this.refreshPanel();
    }));
    this.app.workspace.onLayoutReady(() => this.attempt(() => this.showPanelOnce()));
  }

  /** はじめての人がパネルを見つけられるように1回だけ開く。閉じた人には、もう勝手に出さない */
  async showPanelOnce() {
    if (this.settings.panelShown) return;
    await this.openPanel();
    this.settings.panelShown = true;
    await this.saveData(this.settings);
  }

  onunload() {
    if (this.running) this.running.stop();
  }

  async attempt(run) {
    try { return await run(); } catch (e) { new obsidian.Notice(e.message || String(e), 10000); }
  }

  /** いま見ているノート。パネルを押したあとでも、直前のノートを返す */
  currentNote() {
    const { workspace } = this.app;
    const view = workspace.getActiveViewOfType(obsidian.MarkdownView) || workspace.getMostRecentLeaf()?.view;
    return view instanceof obsidian.MarkdownView && view.file ? view : null;
  }

  requireNote() {
    const current = this.currentNote();
    if (!current) throw new Error("問題ノートを開いてから使ってください");
    const view = this.codeView(current);
    const text = view.editor.getValue();
    const blocks = findPythonBlocks(text);
    const block = pickBlock(blocks, view.editor.getCursor().line);
    return { view, text, blocks, block };
  }

  requireCode() {
    const note = this.requireNote();
    if (!note.block || !note.block.code.trim()) throw new Error("```python のコードブロックが見つからないか、空です");
    return note;
  }

  replaceBlock(view, block, code) {
    const lines = code.replace(/\n$/, "").split("\n");
    if (block.end === block.start + 1) {
      view.editor.replaceRange(lines.join("\n") + "\n", { line: block.end, ch: 0 });
    } else {
      view.editor.replaceRange(lines.join("\n"), { line: block.start + 1, ch: 0 }, { line: block.end - 1, ch: view.editor.getLine(block.end - 1).length });
    }
  }

  // --- 問題を取り込む ---

  async askProblem(mode) {
    const copied = await navigator.clipboard.readText().catch(() => "");
    const page = mode === "import" ? readCopiedPage(await readClipboardHtml()) : null;
    const first = page?.target ? pageUrl(page.target, "task") : copied.length < 300 && parseProblemInput(copied) ? copied.trim() : "";
    const run = mode === "blank" ? (input) => this.createBlankNote(input) : (input) => this.importProblem(input, page);
    new ProblemModal(this.app, mode, first, Boolean(page), (input) => this.attempt(() => run(input))).open();
  }

  /** コピーしたページがあればそこから、なければ、ログインなしで見られる問題ページを1ページだけ読む */
  async importProblem(input, page = null) {
    const target = requireTarget(input);
    // もうノートがあれば、AtCoderにはつながずにそれを開く
    if (await this.openExisting(target.task)) return;
    if (page && (!page.target || page.target.task === target.task)) {
      await this.createNote(readProblem(page.doc, pageUrl(target, "task")));
      return;
    }
    if (this.importing) throw new Error("いま別の問題を取り込んでいます");
    this.importing = true;
    try {
      const url = pageUrl(target, "task");
      const res = await obsidian.requestUrl({ url: `${url}?lang=ja`, throw: false }).catch(() => null);
      if (!res) throw new Error("AtCoderにつながりませんでした。ネットの接続を確かめてください");
      const problem = res.status === 200 ? readProblem(new DOMParser().parseFromString(res.text, "text/html"), url) : null;
      if (!problem) {
        throw new Error(`${target.task} を読めませんでした（${res.status}）。コンテスト中など、ログインが必要なページかもしれません。\nブラウザで問題ページを開いて、全部選んで（${obsidian.Platform.isMacOS ? "⌘A" : "Ctrl+A"}）コピー（${obsidian.Platform.isMacOS ? "⌘C" : "Ctrl+C"}）してから、もう一度「問題を取り込む」を押してください`);
      }
      await this.createNote(problem);
    } finally {
      this.importing = false;
    }
  }

  /** ページを読めないとき用。問題文とサンプルを自分で貼る */
  async createBlankNote(input) {
    const target = requireTarget(input);
    if (await this.openExisting(target.task)) return;
    await this.createNote({ ...target, title: target.task, contestTitle: target.contest, timeLimit: null, url: pageUrl(target, "task"), statement: BLANK_STATEMENT });
  }

  folder() { return obsidian.normalizePath(this.settings.folder || DEFAULT_SETTINGS.folder); }

  async makeFolder() {
    const folder = this.folder();
    if (!this.app.vault.getAbstractFileByPath(folder)) await this.app.vault.createFolder(folder);
    return folder;
  }

  async openExisting(task) {
    const prefix = this.folder() + "/";
    const same = this.app.vault.getMarkdownFiles().find((f) => f.path.startsWith(prefix) && !f.basename.endsWith(".excalidraw") && (f.basename === task || f.basename.startsWith(task + " ")));
    if (!same) return false;
    await this.show(same);
    new obsidian.Notice("前に作ったノートを開きました");
    return true;
  }

  async createNote(problem) {
    const { vault } = this.app;
    const folder = await this.makeFolder();
    const file = await vault.create(`${folder}/${noteName(problem.task, problem.title)}.md`, buildNote(problem, localDate(), this.settings.complexityHints));
    if (!this.settings.statsNoteMade) await this.makeStatsNote();
    await this.show(file, problem.statement !== BLANK_STATEMENT);
  }

  /** ノートを開く。並べて見ていたときは、次の問題も並べて開く */
  async show(file, canSplit = true) {
    const { workspace } = this.app;
    const current = this.currentNote();
    const code = current && this.codeView(current);
    const statement = code && this.statementLeaf(code);
    const leaf = statement ? code.leaf : workspace.getLeaf(false);
    if (statement) statement.detach();
    await leaf.openFile(file, { active: true });
    await this.openPanel();
    if (canSplit && (statement || this.settings.sideBySide)) await this.openSideBySide(leaf);
  }

  // --- 問題文とコードを並べる ---

  markdownLeaves(file) {
    return this.app.workspace.getLeavesOfType("markdown").filter((l) => l.view instanceof obsidian.MarkdownView && l.view.file?.path === file.path);
  }

  /** 左の問題文（読む用）を見ているときでも、書きこむ先は右のコードにする */
  codeView(view) {
    if (view.getMode() !== "preview") return view;
    const other = this.markdownLeaves(view.file).find((l) => l.view.getMode() !== "preview");
    return other ? other.view : view;
  }

  /** 並べて見ているときの、問題文のほう。並べていなければ null */
  statementLeaf(code) {
    if (code.getMode() === "preview") return null;
    return this.markdownLeaves(code.file).find((l) => l.view !== code && l.view.getMode() === "preview") || null;
  }

  isSplit() {
    const view = this.currentNote();
    return Boolean(view && this.statementLeaf(this.codeView(view)));
  }

  async toggleSideBySide() {
    const { view } = this.requireNote();
    const statement = this.statementLeaf(view);
    if (statement) statement.detach();
    else await this.openSideBySide(view.leaf);
    this.refreshPanel();
  }

  async openSideBySide(leaf) {
    const { workspace } = this.app;
    if (leaf.view.getMode() === "preview") await leaf.setViewState({ type: "markdown", state: { ...leaf.view.getState(), mode: "source" } });
    const { file } = leaf.view;
    const left = workspace.createLeafBySplit(leaf, "vertical", true);
    await left.openFile(file, { active: false, state: { mode: "preview" }, eState: { subpath: "#問題" } });
    workspace.setActiveLeaf(leaf, { focus: true });
    const { editor } = leaf.view;
    const block = findPythonBlocks(editor.getValue())[0];
    if (!block) return;
    const at = { line: block.start + 1, ch: 0 };
    editor.setCursor(at);
    editor.scrollIntoView({ from: { line: Math.max(0, block.start - 2), ch: 0 }, to: at }, true);
  }

  // --- 考察を手伝う ---

  /** 白紙の図を1枚作って「考察」に入れる。iPad などで開いて、手で描くためのもの */
  async addHandwriting() {
    const { view } = this.requireNote();
    const path = await this.createDrawing(view.file, "手書き", (ea) => {
      // まっ白だとノートの中でつぶれて、押す場所もわからないので、紙の大きさのうすい枠だけ置く
      Object.assign(ea.style, { strokeColor: "#ced4da", roughness: 0 });
      ea.getElement(ea.addRect(0, 0, 800, 450)).locked = true; // 描くときに、動いたり消えたりしないようにする
    });
    this.insertThinking(view, embed(path));
    new obsidian.Notice("「考察」に手書きノートを入れました");
  }

  async addFigure() {
    const { view, text } = this.requireNote();
    const figures = readFigures(text);
    if (!figures.length) throw new Error(`描けるグラフやマス目が見つかりませんでした。頂点が${MAX_VERTICES}個、辺が${MAX_EDGES}本までの入力例を描けます`);
    this.insertThinking(view, embed(await this.createDrawing(view.file, "図", (ea) => drawFigures(ea, figures))));
    new obsidian.Notice(`「考察」に図を入れました${figures.some((f) => f.figure.cut) ? `\n大きいので、左上の${MAX_GRID}×${MAX_GRID}だけにしています` : ""}`);
  }

  insertThinking(view, block) {
    const at = findPlanLine(view.editor.getValue());
    if (at === null) view.editor.replaceRange(`\n${block}\n`, view.editor.getCursor());
    else view.editor.replaceRange(`${block}\n\n`, { line: at, ch: 0 });
  }

  /** 図のファイルは Excalidraw に作ってもらう。同じ名前があれば、Excalidraw が番号をつける */
  async createDrawing(file, kind, draw) {
    const api = excalidraw();
    if (!api) throw new Error("プラグイン「Excalidraw」を入れて、オンにしてから使ってください");
    const ea = api.getAPI();
    ea.reset();
    ea.setTheme(activeDocument.body.classList.contains("theme-dark") ? 1 : 0);
    draw(ea);
    // 最後に使った色や大きさが、開いたときのペンの設定になる。うすい灰色のままにしない
    Object.assign(ea.style, { strokeColor: "#000000", backgroundColor: "transparent", strokeStyle: "solid", roughness: 1, fontSize: 20 });
    const parent = file.parent && file.parent.path !== "/" ? `${file.parent.path}/` : "";
    const path = await ea.create({ filename: `${file.basename} ${kind}`, foldername: obsidian.normalizePath(`${parent}図`), silent: true });
    if (typeof path !== "string") throw new Error("Excalidrawで図を作れませんでした。Excalidrawを最新版にしてみてください");
    return path;
  }

  writeInput() {
    const { view, text, block } = this.requireNote();
    if (!block) throw new Error("```python のコードブロックが見つかりません");
    if (/\binput\(|\bstdin\b/.test(block.code)) throw new Error("入力を受け取るコードが、もうあるようです。書き直すときは、先に消してください");
    const format = readFormat(text), inputs = readSamples(text).map((s) => s.input).filter((s) => s.trim());
    const code = format && inputs.length ? inputCode(format, inputs, /文字列/.test(text)) : "";
    if (!code || code === UNREAD) throw new Error("入力の形を読み取れませんでした");
    this.replaceBlock(view, block, addInputCode(block.code, code));
    new obsidian.Notice(code.includes(UNREAD) ? "途中までコードを書きました。残りは自分で書いてください" : "入力を受け取るコードを書きました");
  }

  // --- テスト ---

  async test() {
    const { view, text, block } = this.requireCode();
    const samples = readSamples(text).filter((s) => s.input.trim() || (s.output || "").trim());
    if (!samples.length) throw new Error("サンプルが見つかりません。「入力例 1」の見出しの下に、コードブロックで書いてください");
    if (this.running) this.running.stop();
    const run = this.running = { stopped: false, child: null, stop() { this.stopped = true; if (this.child) this.child.kill(); } };

    const fs = require("fs"), path = require("path");
    let dir = null;
    try {
      await this.openPanel();
      const python = await findPython(this.settings.pythonPath);
      dir = fs.mkdtempSync(path.join(require("os").tmpdir(), "problem-notes-"));
      const file = path.join(dir, "main.py");
      fs.writeFileSync(file, block.code, "utf8");
      const limit = Number(/^time_limit:\s*([\d.]+)/m.exec(text)?.[1]) || 2;
      const items = samples.map((s) => ({ ...s, status: "…" }));
      this.results = { path: view.file.path, items, limit };
      this.refreshPanel();
      for (const item of items) {
        // 手元のPythonはPyPyより遅いことがあるので、待つ時間は長めにする
        const r = await runProcess(python, [file], item.input, Math.max(5, limit * 2.5) * 1000, (c) => { run.child = c; });
        if (run.stopped) return;
        if (r.failed) throw new Error(`Pythonを動かせませんでした：${r.failed}`);
        item.ms = r.ms;
        item.actual = r.stdout;
        item.error = r.stderr ? readableError(r.stderr) : "";
        item.status = r.timedOut ? "TLE" : r.tooLong ? "OLE" : r.code !== 0 ? "RE"
          : item.output === undefined ? "出力" : sameOutput(r.stdout, item.output) ? "AC" : "WA";
        this.refreshPanel();
      }
    } finally {
      if (dir) fs.rmSync(dir, { recursive: true, force: true });
      if (this.running === run) this.running = null;
      this.refreshPanel();
    }
  }

  // --- 提出 ---

  async copyAndOpen() {
    const { text, blocks, block } = this.requireCode();
    const task = findTask(text);
    if (!task) throw new Error("ノートに問題のURL（https://atcoder.jp/contests/…/tasks/…）を入れてください");
    await navigator.clipboard.writeText(block.code).catch(() => { throw new Error("コードをコピーできませんでした。Obsidianの画面をクリックしてから、もう一度押してください"); });
    await require("electron").shell.openExternal(pageUrl(task, this.settings.openPage));
    const which = blocks.length > 1 ? `${blocks.indexOf(block) + 1}番目のコードブロック` : "コード";
    new obsidian.Notice(`${which}をコピーしました。提出フォームに貼り付けてください`, 6000);
  }

  // --- 結果の記録と集計 ---

  /** 問題ノートなら、そのプロパティ。ちがうノートなら null */
  problemInfo(file) {
    const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
    const task = fm && typeof fm.url === "string" ? findTask(fm.url) : null;
    return task && !file.basename.endsWith(".excalidraw") ? { ...task, file, status: String(fm.status ?? ""), solved: asDate(fm.solved), review: asDate(fm.review) } : null;
  }

  collectProblems() {
    return this.app.vault.getMarkdownFiles().map((f) => this.problemInfo(f)).filter(Boolean);
  }

  async record(result) {
    const { view } = this.requireNote();
    if (!this.problemInfo(view.file)) throw new Error("プロパティの url に問題のURLがあるノートで使ってください");
    await view.save(); // 打ったばかりの文字を残してから書きかえる
    let after = null;
    await this.app.fileManager.processFrontMatter(view.file, (fm) => { after = applyResult(fm, result, localDate()); });
    new obsidian.Notice(`「${after.status}」で記録しました${after.review ? `\n${shortDate(after.review)} に復習に出します` : ""}`);
  }

  /** 集計ノート。名前や場所を変えていても、プロパティで見つける */
  findStatsNote() {
    const { vault, metadataCache } = this.app;
    return vault.getMarkdownFiles().find((f) => metadataCache.getFileCache(f)?.frontmatter?.problem_notes === "stats") || vault.getAbstractFileByPath(this.statsPath());
  }

  statsPath() { return `${this.folder()}/📊 集計.md`; }

  async makeStatsNote() {
    const note = this.findStatsNote() || await this.app.vault.create(this.statsPath(), STATS_NOTE);
    if (!this.settings.statsNoteMade) {
      this.settings.statsNoteMade = true;
      await this.saveData(this.settings);
    }
    return note;
  }

  async openStats() {
    const { workspace } = this.app;
    await this.makeFolder();
    const note = await this.makeStatsNote();
    const leaf = this.markdownLeaves(note)[0] || workspace.getLeaf("tab");
    if (leaf.view?.file?.path !== note.path) await leaf.openFile(note, { active: true, state: { mode: "preview" } });
    await workspace.revealLeaf(leaf);
  }

  refreshStats() {
    for (const block of this.statsBlocks) block.render();
  }

  // --- パネル ---

  async openPanel() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(PANEL)[0];
    if (!leaf) {
      leaf = workspace.getRightLeaf(false);
      await leaf.setViewState({ type: PANEL, active: false });
    }
    await workspace.revealLeaf(leaf);
    this.refreshPanel();
  }

  refreshPanel() {
    for (const leaf of this.app.workspace.getLeavesOfType(PANEL)) if (leaf.view instanceof ProblemPanel) leaf.view.render();
  }
}

/** Excalidraw プラグインがほかのプラグインに公開している窓口。入っていなければ null */
function excalidraw() {
  const api = window.ExcalidrawAutomate;
  return api && typeof api.getAPI === "function" ? api : null;
}

function embed(path) { return `![[${path.replace(/\.md$/, "")}]]`; }

function requireTarget(input) {
  const target = parseProblemInput(input);
  if (!target) throw new Error("問題のURL（https://atcoder.jp/contests/…/tasks/…）か、abc300_c のような形で入れてください");
  return target;
}

/** 右側のパネル。ボタンとテスト結果を並べる */
class ProblemPanel extends obsidian.ItemView {
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; }
  getViewType() { return PANEL; }
  getDisplayText() { return "Problem Notes for AtCoder"; }
  getIcon() { return ICON; }
  async onOpen() { this.render(); }

  render() {
    const { plugin, contentEl } = this;
    const view = plugin.currentNote();
    const results = view && plugin.results && plugin.results.path === view.file.path ? plugin.results : null;
    const allPassed = results && !plugin.running && results.items.every((i) => i.status === "AC");
    contentEl.empty();
    contentEl.addClass("problem-notes");
    contentEl.createDiv({ cls: "problem-notes-title", text: view ? view.file.basename : "問題を取り込むか、問題ノートを開いてください" });

    const button = (parent, text, run, cta, always) => {
      const b = parent.createEl("button", { text, cls: cta ? "mod-cta" : "" });
      b.disabled = !view && !always;
      b.addEventListener("click", () => plugin.attempt(run));
    };
    const top = contentEl.createDiv({ cls: "problem-notes-buttons" });
    button(top, "問題を取り込む", () => plugin.askProblem("import"), !view, true);
    button(top, "集計を見る", () => plugin.openStats(), false, true);
    if (excalidraw()) button(contentEl.createDiv({ cls: "problem-notes-buttons is-wide is-tall" }), "手書きノートを作る", () => plugin.addHandwriting());
    const figure = view && excalidraw() && readFigures(view.editor.getValue())[0];
    if (figure) button(contentEl.createDiv({ cls: "problem-notes-buttons is-wide" }), figure.figure.type === "grid" ? "マス目を描く" : "グラフを描く", () => plugin.addFigure());
    const work = contentEl.createDiv({ cls: "problem-notes-buttons" });
    button(work, "入力コードを書く", () => plugin.writeInput());
    plugin.shownSplit = plugin.isSplit();
    button(work, plugin.shownSplit ? "1つに戻す" : "並べて見る", () => plugin.toggleSideBySide());
    button(contentEl.createDiv({ cls: "problem-notes-buttons is-wide" }), "テスト", () => plugin.test(), view && !allPassed);
    button(contentEl.createDiv({ cls: "problem-notes-buttons is-wide" }), "コードをコピーしてAtCoderを開く", () => plugin.copyAndOpen(), allPassed);

    const info = view && plugin.problemInfo(view.file);
    plugin.shownStatus = info ? info.status : undefined;
    if (info) {
      const row = contentEl.createDiv({ cls: "problem-notes-record" });
      row.createSpan({ cls: "problem-notes-label", text: "結果" });
      for (const result of ["自力AC", "解説AC", "あとで"]) {
        const now = info.status === result || (result === "自力AC" && info.status === "復習AC");
        const b = row.createEl("button", { text: now ? info.status : result, cls: now ? "is-active" : "" });
        b.setAttribute("aria-pressed", String(now));
        b.addEventListener("click", () => plugin.attempt(() => plugin.record(result)));
      }
    }

    if (!results) return;
    const passed = results.items.filter((i) => i.status === "AC").length;
    contentEl.createDiv({
      cls: "problem-notes-summary",
      text: plugin.running ? "テスト中…" : allPassed ? `サンプル ${passed}個、全部AC！` : `${results.items.length}個中 ${passed}個 AC`,
    });
    for (const item of results.items) {
      const box = contentEl.createEl("details", { cls: "problem-notes-result" });
      box.open = !["AC", "…"].includes(item.status);
      const head = box.createEl("summary");
      head.createSpan({ cls: `problem-notes-badge is-${item.status === "AC" ? "ok" : ["…", "出力"].includes(item.status) ? "wait" : "ng"}`, text: item.status });
      head.createSpan({ text: `入力例 ${item.name}` });
      if (item.ms !== undefined) head.createSpan({ cls: "problem-notes-time", text: `${item.ms} ms${item.ms > results.limit * 1000 ? "・制限超え" : ""}` });
      const part = (label, text) => {
        if (text === undefined || text === "") return;
        box.createDiv({ cls: "problem-notes-label", text: label });
        box.createEl("pre", { text: text.length > 3000 ? text.slice(0, 3000) + "\n…（長いので省略）" : text });
      };
      if (item.error) part("エラー", item.error);
      part("入力", item.input);
      part("正しい出力", item.output);
      if (item.actual !== undefined) part("自分の出力", item.actual || "（何も出ていません）");
    }
  }
}

/** 集計ノートの中身。数字は全部、問題ノートのプロパティから出す */
class StatsBlock extends obsidian.MarkdownRenderChild {
  constructor(el, plugin) { super(el); this.plugin = plugin; }

  onload() { this.plugin.statsBlocks.add(this); this.render(); }
  onunload() { this.plugin.statsBlocks.delete(this); }

  render() {
    const { containerEl: contentEl, plugin } = this;
    const today = localDate();
    const problems = plugin.collectProblems();
    const s = summarize(problems, today);
    contentEl.empty();
    contentEl.addClass("problem-notes-stats");
    if (!problems.length) {
      contentEl.createEl("p", { text: "まだ問題ノートがありません。問題を取り込んで、解いたあとに右のパネルで結果を記録すると、ここに集まります。" });
      return;
    }

    const tiles = contentEl.createDiv({ cls: "problem-notes-tiles" });
    const tile = (label, value, unit) => {
      const t = tiles.createDiv({ cls: "problem-notes-tile" });
      t.createDiv({ cls: "problem-notes-label", text: label });
      const v = t.createDiv({ cls: "problem-notes-number", text: value });
      v.createSpan({ text: unit });
    };
    tile("解いた問題", String(s.total), "問");
    tile("この7日間", String(s.week), "問");
    tile("はじめから自力", s.total ? String(Math.round((s.self / s.total) * 100)) : "–", s.total ? "%" : "");

    const section = (title) => {
      const box = contentEl.createEl("section");
      box.createEl("h3", { text: title });
      return box;
    };
    const links = (box, items, note) => {
      const ul = box.createEl("ul", { cls: "problem-notes-links" });
      for (const p of items) {
        const li = ul.createEl("li");
        const a = li.createEl("a", { text: p.file.basename, href: "#" });
        a.addEventListener("click", (e) => { e.preventDefault(); plugin.attempt(() => plugin.app.workspace.getLeaf("tab").openFile(p.file)); });
        li.createSpan({ cls: "problem-notes-time", text: note(p) });
      }
    };

    const review = section(`今日までに復習する問題（${s.due.length}問）`);
    if (s.due.length) links(review, s.due, (p) => `${shortDate(p.review)}〜`);
    else review.createEl("p", { cls: "problem-notes-label", text: s.later.length ? `いまはありません。次は ${shortDate(s.later[0].review)} です` : "いまはありません。「解説AC」で記録した問題が、1週間後にここに出ます" });

    const calendar = section(`この${WEEKS}週間（${shortDate(s.days[0].date)}〜${shortDate(today)}）`);
    const grid = calendar.createDiv({ cls: "problem-notes-calendar" });
    for (const { date, count } of s.days) {
      grid.createDiv({ cls: `problem-notes-day is-${Math.min(count, 4)}` }).setAttribute("aria-label", `${shortDate(date)}：${count}問`);
    }
    const scale = calendar.createDiv({ cls: "problem-notes-scale" });
    scale.createSpan({ text: "0問" });
    for (let k = 0; k <= 4; k++) scale.createDiv({ cls: `problem-notes-day is-${k}` });
    scale.createSpan({ text: "4問以上" });

    const table = section("問題の種類ごと").createEl("table", { cls: "problem-notes-kinds" });
    const head = table.createEl("thead").createEl("tr");
    for (const t of ["種類", "自力AC", "復習AC", "解説AC", "まだ"]) head.createEl("th", { text: t });
    const body = table.createEl("tbody");
    for (const k of s.kinds) {
      const tr = body.createEl("tr");
      tr.createEl("th", { text: k.kind });
      for (const key of ["self", "reviewed", "helped", "open"]) tr.createEl("td", { text: String(k[key]), cls: k[key] ? "" : "is-zero" });
    }

    if (s.open.length) links(section(`まだ解いていない問題（${s.open.length}問）`), s.open, (p) => p.status || "");
  }
}

class ProblemModal extends obsidian.Modal {
  constructor(app, mode, first, fromPage, onSubmit) { super(app); this.mode = mode; this.first = first; this.fromPage = fromPage; this.onSubmit = onSubmit; }

  onOpen() {
    this.titleEl.setText(this.mode === "blank" ? "問題文を自分で貼るノートを作る" : "問題を取り込む");
    const form = this.contentEl.createEl("form", { cls: "problem-notes-import" });
    const input = form.createEl("input", { type: "text", placeholder: "問題のURL、または abc300_c" });
    input.setAttribute("aria-label", "問題のURL");
    input.value = this.first;
    form.createEl("button", { text: "ノートを作る", cls: "mod-cta", type: "submit" });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!input.value.trim()) return;
      this.close();
      this.onSubmit(input.value);
    });
    if (this.mode === "import") {
      this.contentEl.createDiv({ cls: "problem-notes-label", text: this.fromPage
        ? `コピーした問題ページから作ります${this.first ? "" : "。問題のURLも入れてください"}`
        : "コンテスト中の問題は、ブラウザで問題ページを全部選んでコピーしてから開くと取り込めます" });
    }
    input.focus();
    input.select();
  }

  onClose() { this.contentEl.empty(); }
}

class ProblemNotesSettings extends obsidian.PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }

  display() {
    const { containerEl, plugin } = this;
    containerEl.empty();
    const save = async (key, value) => { plugin.settings[key] = value; await plugin.saveData(plugin.settings); };
    new obsidian.Setting(containerEl).setName("問題ノートを入れるフォルダ")
      .addText((t) => t.setPlaceholder(DEFAULT_SETTINGS.folder).setValue(plugin.settings.folder).onChange((v) => save("folder", v.trim().replace(/^\/+|\/+$/g, ""))));
    new obsidian.Setting(containerEl).setName("取り込んだら並べて開く").setDesc("左に問題文、右にコードを開きます。パネルの「並べて見る」でいつでも切りかえられます")
      .addToggle((t) => t.setValue(plugin.settings.sideBySide).onChange((v) => save("sideBySide", v)));
    new obsidian.Setting(containerEl).setName("計算量の目安").setDesc("取り込んだノートの「考察」に、制約から出した計算量の目安を入れます。オフにしても、もう作ったノートは変わりません")
      .addToggle((t) => t.setValue(plugin.settings.complexityHints).onChange((v) => save("complexityHints", v)));
    new obsidian.Setting(containerEl).setName("コードの自動字下げ").setDesc("Pythonのコードブロックで、Enterを押すと字下げをそろえます。ほかのプラグインとぶつかるときはオフにしてください")
      .addToggle((t) => t.setValue(plugin.settings.autoIndent).onChange((v) => save("autoIndent", v)));
    new obsidian.Setting(containerEl).setName("短縮入力").setDesc("Pythonのコードブロックで、左の言葉のすぐあとにTabを押すと、右のコードに広がります。$0 はカーソルの場所です。全部消すとオフになります")
      .addTextArea((t) => {
        t.inputEl.rows = 7;
        t.inputEl.addClass("problem-notes-snippets");
        t.setValue(plugin.settings.snippets ?? DEFAULT_SNIPPETS).onChange((v) => save("snippets", v));
      });
    new obsidian.Setting(containerEl).setName("Pythonの場所").setDesc("テストに使います。空なら自動で探します")
      .addText((t) => t.setPlaceholder(obsidian.Platform.isWin ? "C:\\…\\python.exe" : "/usr/local/bin/python3").setValue(plugin.settings.pythonPath)
        .onChange((v) => save("pythonPath", v.trim().replace(/^"|"$/g, ""))));
    new obsidian.Setting(containerEl).setName("提出のときに開くページ")
      .addDropdown((d) => d.addOption("task", "問題ページ（下に提出フォーム）").addOption("submit", "提出ページ")
        .setValue(plugin.settings.openPage).onChange((v) => save("openPage", v)));
  }
}

module.exports = ProblemNotesPlugin;
module.exports.internals = { pythonEnter, pythonBackspace, findTask, parseProblemInput, readProblem, mathToTex, readCopiedPage, findPythonBlocks, pickBlock, pageUrl,
  noteName, buildNote, readLimits, complexityHints, readSamples, sameOutput, readableError, findPython, readFormat, readFigure, readFigures, layoutGraph, crowding, drawFigures, inputCode, addInputCode, readSnippets, expandSnippet, applyResult, problemKind, summarize, StatsBlock, ProblemPanel, ProblemModal };

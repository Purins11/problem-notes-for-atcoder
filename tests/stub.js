// Obsidian の代わり（テスト用）
const Module = require("module"), fs = require("fs");
const notices = [];
globalThis.window = globalThis;
class Editor {
  constructor(t) { this.t = t; this.c = { line: 1e9, ch: 0 }; }
  getValue() { return this.t; } getCursor() { return this.c; } setCursor(c) { this.c = c; } scrollIntoView(r) { this.shown = r; } getLine(n) { return this.t.split("\n")[n]; }
  replaceRange(x, a, b = a) { const off = (p) => this.t.split("\n").slice(0, p.line).reduce((s, l) => s + l.length + 1, 0) + p.ch; const [i, j] = [off(a), off(b)]; this.t = this.t.slice(0, i) + x + this.t.slice(j); }
}
class MarkdownView { constructor(file, text) { this.file = file; this.editor = new Editor(text); } async save() {} getMode() { return this.mode || "source"; } getState() { return { file: this.file.path, mode: this.getMode() }; } }
class ItemView { constructor(leaf) { this.leaf = leaf; this.contentEl = fakeEl(); } }
function fakeEl() { const e = { empty() {}, setAttribute() {}, addClass() {}, addEventListener() {}, createDiv: () => fakeEl(), createEl: () => fakeEl(), createSpan: () => fakeEl() }; return e; }
class Plugin {
  constructor(app) { this.app = app; this.commands = {}; this.views = {}; }
  async loadData() { return this._d; } async saveData(d) { this._d = JSON.parse(JSON.stringify(d)); }
  addCommand(c) { this.commands[c.id] = c; } addRibbonIcon() {} addSettingTab() {} registerEvent() {} registerEditorExtension() {} registerMarkdownCodeBlockProcessor(n, f) { this.blocks = { [n]: f }; }
  registerView(t, f) { this.app.workspace.factories[t] = f; }
}
function makeApp(initial = {}) {
  const files = new Map(Object.entries(initial)); const folders = new Set(["03 notebook"]);
  const fileOf = (path) => ({ path, basename: path.split("/").pop().replace(/\.md$/, "") });
  const leaves = [];
  const makeLeaf = () => { const leaf = { _v: null, get view() { return this._v; }, set view(v) { if (v) v.leaf = this; this._v = v; },
    async openFile(f, o = {}) { this.view = new MarkdownView(f, files.get(f.path)); this.view.mode = o.state?.mode; this.eState = o.eState; if (o.active !== false) app.active = this; },
    async setViewState({ state }) { this.view.mode = state.mode; }, detach() { leaves.splice(leaves.indexOf(this), 1); if (app.active === this) app.active = leaves[0]; } }; leaves.push(leaf); return leaf; };
  const main = makeLeaf();
  const app = { files, main, leaves, active: main };
  app.vault = { getAbstractFileByPath: (p) => (folders.has(p) || files.has(p) ? {} : null), async createFolder(p) { folders.add(p); },
    getMarkdownFiles: () => [...files.keys()].map(fileOf), async create(p, t) { if (files.has(p)) throw new Error("exists"); if (!folders.has(p.split("/").slice(0, -1).join("/"))) throw new Error("no folder"); files.set(p, t); return fileOf(p); } };
  const propsOf = (f) => { const m = /^---\n([\s\S]*?)\n---/.exec(files.get(f.path) || ""); return m && Object.fromEntries(m[1].split("\n").map((l) => /^(\w+): ?(.*)$/.exec(l)).filter(Boolean).map((x) => [x[1], x[2]])); };
  app.metadataCache = { on: () => ({}), getFileCache: (f) => ({ frontmatter: propsOf(f) || undefined }) };
  app.fileManager = { async processFrontMatter(f, fn) { const p = propsOf(f); fn(p); files.set(f.path, files.get(f.path).replace(/^---\n[\s\S]*?\n---/, "---\n" + Object.entries(p).map(([k, v]) => `${k}: ${v}`).join("\n") + "\n---")); } };
  let panel = null;
  app.workspace = { factories: {}, on: () => ({}), onLayoutReady: (f) => f(), getLeaf: () => app.active, getMostRecentLeaf: () => app.active, setActiveLeaf(l) { app.active = l; }, createLeafBySplit(l, dir, before) { const n = makeLeaf(); leaves.pop(); leaves.splice(leaves.indexOf(l) + (before ? 0 : 1), 0, n); return n; },
    getActiveViewOfType: (T) => (app.active.view instanceof T ? app.active.view : null), getLeavesOfType: (type) => (type === "markdown" ? [...leaves] : panel ? [panel] : []),
    getRightLeaf: () => ({ async setViewState({ type }) { panel = this; this.view = app.workspace.factories[type](this); } }), async revealLeaf() {} };
  return app;
}
let offline = false;
const { JSDOM } = require("jsdom");
globalThis.DOMParser = new JSDOM("").window.DOMParser;
class Modal { constructor(app) { this.app = app; } open() { Modal.last = this; } }
const asked = [];
async function requestUrl({ url }) {
  if (offline) throw new Error("offline");
  if (url.startsWith("https://atcoder.jp/")) {
    asked.push(url);
    return url.includes("/tst001_c?") ? { status: 200, text: fs.readFileSync(__dirname + "/mock_task.html", "utf8") } : url.includes("login") ? { status: 200, text: "<title>login</title>" } : { status: 404, text: "" };
  }
  throw new Error("wrong url " + url);
}
const opened = [];
class MarkdownRenderChild { constructor(el) { this.containerEl = el; } }
const obsidian = { MarkdownRenderChild, debounce: (f) => f, Platform: { isWin: process.platform === "win32", isMacOS: process.platform === "darwin" }, Plugin, PluginSettingTab: class {}, Setting: class {}, MarkdownView, ItemView, Modal, requestUrl, normalizePath: (p) => p,
  Notice: class { constructor(t) { notices.push(t); } } };
// Excalidraw 2.30.2 の ExcalidrawAutomate のうち、使っている部分を同じ形でまねたもの
class FakeEA {
  constructor() { this.reset(); }
  reset() { this.elements = {}; this.style = { strokeColor: "#000000", backgroundColor: "transparent", fillStyle: "hachure", strokeStyle: "solid", fontSize: 20, fontFamily: 1, textAlign: "left", verticalAlign: "top" }; this.theme = "light"; }
  setTheme(v) { this.theme = v ? "dark" : "light"; }
  measureText(s) { return { width: [...s].reduce((w, c) => w + (c.charCodeAt(0) > 255 ? 1 : 0.58), 0) * this.style.fontSize, height: this.style.fontSize * 1.25 }; }
  el(type, x, y, width, height, more) { const id = Math.random().toString(36).slice(2, 10).padEnd(8, "0"); this.elements[id] = { id, type, x, y, width, height, angle: 0, strokeColor: this.style.strokeColor, backgroundColor: this.style.backgroundColor, fillStyle: this.style.fillStyle, strokeWidth: 1, strokeStyle: this.style.strokeStyle, roughness: 1, opacity: 100, roundness: null, seed: 1, version: 1, versionNonce: 1, updated: 1, isDeleted: false, groupIds: [], boundElements: [], link: null, locked: false, frameId: null, ...more }; return id; }
  addRect(x, y, w, h) { return this.el("rectangle", x, y, w, h); }
  addEllipse(x, y, w, h) { return this.el("ellipse", x, y, w, h); }
  // 本物は、丸のふちから少し離れたところで線を止める（GAP = 4）
  connectObjects(a, ca, b, cb, f) { const A = this.elements[a], B = this.elements[b], c = (e) => [e.x + e.width / 2, e.y + e.height / 2], [ax, ay] = c(A), [bx, by] = c(B), d = Math.hypot(bx - ax, by - ay), r = A.width / 2 + 4, ux = (bx - ax) / d, uy = (by - ay) / d, w = (d - 2 * r) * ux, h = (d - 2 * r) * uy;
    const bind = (e) => ({ elementId: e, mode: "orbit", fixedPoint: null, focus: 0, gap: 4 });
    const id = this.el("arrow", ax + r * ux, ay + r * uy, Math.abs(w), Math.abs(h), { points: [[0, 0], [w, h]], elbowed: false, lastCommittedPoint: null, startBinding: bind(a), endBinding: bind(b), startArrowhead: f.startArrowHead, endArrowhead: f.endArrowHead }); A.boundElements.push({ type: "arrow", id }); B.boundElements.push({ type: "arrow", id }); return id; }
  addText(x, y, text, f = {}) { const m = this.measureText(text); return this.el("text", x, y, m.width, m.height, { text, originalText: text, rawText: text, fontSize: this.style.fontSize, fontFamily: 1, textAlign: f.textAlign ?? "left", verticalAlign: f.textVerticalAlign ?? "top", containerId: null, lineHeight: 1.25, autoResize: true }); }
  getElement(id) { return this.elements[id]; }
  addToGroup(ids) { const g = "g" + Math.random().toString(36).slice(2, 9); ids.forEach((id) => this.elements[id].groupIds.push(g)); return g; }
  async create(p) { FakeEA.made.push({ ...p, pen: this.style.strokeColor, theme: this.theme, elements: Object.values(this.elements) }); return `${p.foldername}/${p.filename}.excalidraw.md`; }
}
FakeEA.made = [];
const orig = Module._load;
Module._load = function (n, ...r) { if (n.startsWith("@codemirror/")) return orig.call(this, require.resolve(n), ...r); if (n === "electron") return { clipboard: { readHTML: () => globalThis.copiedHtml || "" }, shell: { openExternal: async (u) => { opened.push(u); } } }; return n === "obsidian" ? obsidian : orig.call(this, n, ...r); };
module.exports = { fakeEl, FakeEA, Modal, asked, notices, makeApp, MarkdownView, opened, setOffline: (v) => (offline = v), Plugin: require("../main.js") };
globalThis.activeDocument = { body: { classList: { contains: () => true } } };

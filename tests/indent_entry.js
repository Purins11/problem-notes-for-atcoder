import * as cmState from "@codemirror/state"; import * as cmView from "@codemirror/view"; import * as cmd from "@codemirror/commands";
const { EditorState } = cmState, { EditorView, keymap } = cmView;
let ext = [];
class Plugin { constructor(a) { this.app = a; } async loadData() {} registerView() {} addCommand() {} addRibbonIcon() {} addSettingTab() {} registerEvent() {} registerMarkdownCodeBlockProcessor() {} registerEditorExtension(e) { ext.push(e); } }
const obs = { MarkdownRenderChild: class {}, debounce: (f) => f, Plugin, PluginSettingTab: class {}, Platform: { isWin: true }, Modal: class {}, ItemView: class {}, MarkdownView: class {}, Setting: class {}, Notice: class {} };
const module = { exports: {} };
new Function("module", "require", "process", window.SRC)(module, (n) => n === "obsidian" ? obs : n === "@codemirror/state" ? cmState : n === "@codemirror/view" ? cmView : {}, { platform: "win32", env: {} });
window.start = async (doc) => {
  ext = []; const plugin = new module.exports({ metadataCache: { on: () => ({}) }, workspace: { on: () => ({}), onLayoutReady() {} } }); await plugin.onload(); Object.assign(plugin.settings, window.SET); window.plugin = plugin;
  window.view?.destroy();
  const at = doc.indexOf("|"); doc = doc.replace("|", "");
  window.view = new EditorView({ parent: document.body, state: EditorState.create({ doc, selection: { anchor: at }, extensions: [keymap.of([{ key: "Tab", run: cmd.insertTab }, ...cmd.defaultKeymap, ...cmd.historyKeymap]), cmd.history(), ext, EditorState.allowMultipleSelections.of(true)] }) });
  view.focus();
};
window.text = () => { const p = view.state.selection.main.head, d = view.state.doc.toString(); return d.slice(0, p) + "|" + d.slice(p); };

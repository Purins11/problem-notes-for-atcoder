// node tests/unit.js
const assert = require("assert"), fs = require("fs"), os = require("os");
const { fakeEl, FakeEA, Plugin, notices, setOffline, makeApp, MarkdownView, Modal, asked, opened } = require("./stub");
const I = Plugin.internals;
let clip = "";
Object.defineProperty(globalThis, "navigator", { value: { clipboard: { readText: async () => clip, writeText: async (t) => { clip = t; } } }, configurable: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // ノートを読む
  assert.equal(I.findTask("https://atcoder.jp/contests/abc300/tasks/abc300_a?lang=en").task, "abc300_a");
  assert.equal(I.findPythonBlocks("```md\n```python\n```\n````py title=\"a\"\n```\nx\n````\n").length, 1);
  assert.equal(I.noteName("abc400_c", "C - 2^a b^2"), "abc400_c 2＾a b＾2");

  // 取り込み
  const app = makeApp(), q = new Plugin(app); await q.onload();
  const ask = async (cmd, copied, typed) => {
    clip = copied; const k = notices.length; await q.commands[cmd].callback();
    const m = Modal.last; m.onSubmit(typed ?? m.first); await wait(60); return [m.first, notices.slice(k).join("|")];
  };
  const url = "https://atcoder.jp/contests/tst001/tasks/tst001_c?lang=en";
  assert.deepEqual(await ask("import-problem", url), [url, ""]);
  assert.deepEqual(asked, ["https://atcoder.jp/contests/tst001/tasks/tst001_c?lang=ja"]);
  const [[path, text]] = [...app.files];
  const statsPath = "atcoder/📊 集計.md"; assert.match(app.files.get(statsPath), /^---\nproblem_notes: stats\n---\n\n```problem-notes-stats\n/, "最初の取り込みで集計ノートもできる");
  assert.equal(path, "atcoder/tst001_c Cat & Dog： 2＾a.md");
  assert.match(text, /^time_limit: 2$/m); assert.match(text, /N ≤ 2×10\^5 → /);
  assert.deepEqual(I.readSamples(text).map((s) => [s.input, s.output]), [["3 1\n1 2 3\n", "6\n"], ["2 1\n10 20\n", "30\n"]]);
  app.files.set(path, "書きかけ");
  assert.match((await ask("import-problem", "", "TST001_C"))[1], /前に作った/);
  assert.equal(asked.length, 1, "2回目はAtCoderにつながない"); assert.equal(app.files.get(path), "書きかけ"); assert.equal(app.files.size, 2);
  const secret = await ask("import-problem", "ないしょの文章", "あああ"); assert.equal(secret[0], ""); assert.match(secret[1], /形で入れて/);
  assert.match((await ask("import-problem", "", "abc999_z"))[1], /読めませんでした（404）/);
  assert.match((await ask("import-problem", "", "https://atcoder.jp/contests/login/tasks/login_a"))[1], /ログイン/);
  setOffline(true); assert.match((await ask("import-problem", "", "abc001_a"))[1], /つながりませんでした/);

  // ページを読めなくても、自分で貼って使える（ネットなし）
  assert.equal((await ask("create-blank-note", "", "abc999_b"))[1], ""); setOffline(false);
  const say = async (note, cmd) => { q.app.main.view = new MarkdownView({ path: "n.md", basename: "n" }, note); const k = notices.length; await q.commands[cmd].callback(); return notices.slice(k).join("|"); };
  let blank = app.files.get("atcoder/abc999_b abc999_b.md") ?? app.files.get("atcoder/abc999_b.md"); assert(blank, [...app.files.keys()].join());
  blank = blank.replace("```python\n\n```", "```python\nprint(int(input()) * 2)\n```");
  assert.match(await say(blank, "test-samples"), /サンプルが見つかりません/);
  blank = blank.replace(/(## 入力例 1\n\n```\n)\n/, "$14\n").replace(/(## 出力例 1\n\n```\n)\n/, "$18\n");
  assert.equal(await say(blank, "test-samples"), ""); assert.deepEqual(q.results.items.map((i) => i.status), ["AC"]);

  // パネルは、はじめての1回だけ自動で開く
  { const shown = async (data) => { const app = makeApp(), x = new Plugin(app); x._d = data; await x.onload(); await wait(20); return [app.workspace.getLeavesOfType().length, x._d?.panelShown]; };
    assert.deepEqual(await shown(undefined), [1, true]); assert.deepEqual(await shown({ panelShown: true }), [0, true]); assert.deepEqual(await shown({ folder: "a" }), [1, true]); }

  // 結果の記録
  { const R = (fm, r, day) => I.applyResult({ ...fm }, r, day);
    assert.deepEqual(R({ status: "挑戦中" }, "自力AC", "2027-01-01"), { status: "自力AC", solved: "2027-01-01" });
    const helped = R({ status: "挑戦中" }, "解説AC", "2026-12-28"); assert.deepEqual(helped, { status: "解説AC", solved: "2026-12-28", review: "2027-01-04" });
    assert.deepEqual(R(helped, "自力AC", "2026-12-28"), { status: "自力AC", solved: "2026-12-28" }, "同じ日なら押しまちがいの直し");
    const again = R(helped, "自力AC", "2027-01-04"); assert.deepEqual(again, { status: "復習AC", solved: "2026-12-28" });
    assert.deepEqual(R(again, "自力AC", "2027-01-09"), again); assert.equal(R(helped, "解説AC", "2027-01-04").review, "2027-01-11"); assert.deepEqual(R(helped, "あとで", "2027-01-01"), { status: "あとで" });
    const K = I.problemKind; assert.deepEqual([K("abc300", "abc300_c"), K("abc001", "abc001_3"), K("abc233", "abc233_ex"), K("arc100", "arc100_a"), K("typical90", "typical90_a"), K("abc100", "arc099_a")], ["ABC C", "ABC C", "ABC Ex", "ARC A", "その他", "ABC A"]);
    const p = (task, status, solved = "", review = "") => ({ contest: task.split("_")[0], task, status, solved, review });
    const s = I.summarize([p("abc1_c", "自力AC", "2027-01-01"), p("abc2_c", "解説AC", "2026-12-25", "2027-01-01"), p("abc3_b", "復習AC", "2026-12-26"), p("arc1_a", "解説AC", "2027-01-01", "2027-01-08"), p("abc4_c", "あとで"), p("abc5_c", "挑戦中"), p("abc6_a", "AC", "2020-01-01")], "2027-01-01");
    assert.deepEqual([s.total, s.self, s.week], [5, 2, 3]); assert.deepEqual(s.kinds.map((k) => Object.values(k).join()), ["ABC A,1,0,0,0", "ABC B,0,1,0,0", "ABC C,1,0,1,2", "ARC A,0,0,1,0"]);
    assert.deepEqual([s.due, s.later, s.open].map((l) => l.map((x) => x.task).join()), ["abc2_c", "arc1_a", "abc4_c,abc5_c"]);
    assert.deepEqual([s.days.at(-1), s.days.length, s.days[0].date], [{ date: "2027-01-01", count: 2 }, 82, "2026-10-12"]); // 2027-01-01 は金曜
    assert.equal(I.summarize([], "2027-01-01").total, 0);
    app.files.set(path, text); q.app.main.view = new MarkdownView({ path, basename: "tst001_c" }, text);
    const k = notices.length; await q.commands["record-solved"].callback(); assert.match(notices.slice(k).join(), /「自力AC」で記録/, notices.slice(k).join());
    const file = q.currentNote().file; assert.equal(q.problemInfo(file).status, "自力AC"); assert.equal(q.collectProblems().filter((x) => x.status === "自力AC").length, 1);
    assert.match(await say("ふつうのノート", "record-solved"), /問題のURLがあるノート/); }

  // 並べて見る
  { const app3 = makeApp(), z = new Plugin(app3); await z.onload(); clip = "";
    const get = async (id) => { await z.commands["import-problem"].callback(); Modal.last.onSubmit(id); await wait(60); };
    const modes = () => app3.leaves.map((l) => `${l.view.file.basename.slice(0, 8)}:${l.view.getMode()}`).join(" ");
    await get("tst001_c"); assert.equal(modes(), "tst001_c:source");
    await z.commands["side-by-side"].callback(); assert.equal(modes(), "tst001_c:preview tst001_c:source"); assert.equal(app3.leaves[0].eState.subpath, "#問題");
    const right = app3.leaves[1]; assert.equal(app3.active, right); assert.equal(right.view.editor.getLine(right.view.editor.c.line - 1), "```python"); assert(z.isSplit());
    app3.active = app3.leaves[0]; // 左の問題文を押したあとでも、右のコードに書きこむ
    const left = app3.active.view.editor.t; await z.commands["write-input"].callback();
    assert.match(right.view.editor.t, /```python\nN, Q = map\(int, input\(\)\.split\(\)\)\n/); assert.equal(app3.leaves[0].view.editor.t, left);
    app3.files.set("atcoder/abc9_a あ.md", "---\nurl: https://atcoder.jp/contests/abc9/tasks/abc9_a\n---\n```python\n\n```\n"); await get("abc9_a"); // 次の問題も並んで開く
    assert.equal(modes(), "abc9_a あ:preview abc9_a あ:source"); assert.equal(app3.leaves[1], right);
    await z.commands["side-by-side"].callback(); assert.equal(modes(), "abc9_a あ:source"); assert(!z.isSplit());
    right.view.mode = "preview"; await z.commands["side-by-side"].callback(); assert.equal(modes(), "abc9_a あ:preview abc9_a あ:source", "読む表示から始めても、右は書ける");
    await z.commands["side-by-side"].callback(); z.settings.sideBySide = true; await get("tst001_c"); assert.equal(modes(), "tst001_c:preview tst001_c:source");
    await z.commands["create-blank-note"].callback(); Modal.last.onSubmit("abc999_b"); await wait(30); assert.equal(modes(), "abc999_b:source", "自分で貼るノートは並べない"); }

  // 集計ノート
  { const app5 = makeApp(), z = new Plugin(app5); await z.onload(); clip = ""; const get = async (id) => { await z.commands["import-problem"].callback(); Modal.last.onSubmit(id); await wait(60); };
    const open = () => app5.leaves.map((l) => l.view.file.path).join();
    await z.commands["open-stats"].callback(); assert(app5.files.has(statsPath), "問題がなくても、ボタンで作れる"); assert.equal(open().split(",").filter((x) => x === statsPath).length, 1); assert.equal(app5.active.view.mode, "preview");
    app5.files.set("別の場所/まとめ.md", app5.files.get(statsPath)); app5.files.delete(statsPath); await get("tst001_c"); assert(!app5.files.has(statsPath), "名前を変えたら、それを使う");
    await z.commands["open-stats"].callback(); assert(!app5.files.has(statsPath)); assert.equal(app5.active.view.file.path, "別の場所/まとめ.md");
    app5.files.delete("別の場所/まとめ.md"); app5.files.delete("atcoder/tst001_c Cat & Dog： 2＾a.md"); await get("tst001_c"); assert.equal(app5.files.size, 1, "消した人には、勝手に作り直さない");
    let child; z.blocks["problem-notes-stats"]("", z.app.workspace.getRightLeaf ? fakeEl() : {}, { addChild: (c) => { child = c; } }); child.onload(); assert(z.statsBlocks.has(child)); z.refreshStats(); child.onunload(); assert.equal(z.statsBlocks.size, 0); }

  // コンテスト中：ブラウザで全部コピーした問題ページから取り込む（copied_page.html は、本物のブラウザでコピーしたもの）
  { const html = fs.readFileSync(require("path").join(__dirname, "copied_page.html"), "utf8"), app7 = makeApp(), z = new Plugin(app7); await z.onload(); clip = "x".repeat(900);
    const open = async (typed) => { const k = notices.length, before = asked.length; await z.commands["import-problem"].callback(); const m = Modal.last; m.onSubmit(typed ?? m.first); await wait(60); return [m, notices.slice(k).join("|"), asked.length - before]; };
    globalThis.copiedHtml = html; let [m, said, net] = await open(); assert.equal(m.first, "https://atcoder.jp/contests/tst001/tasks/tst001_c"); assert.equal(m.fromPage, true); assert.equal(said, ""); assert.equal(net, 0, "AtCoderにはつながない");
    const made = app7.files.get("atcoder/tst001_c Cat & Dog： 2＾a.md"); assert.equal(made.replace("1 + 2 + 3 = 6", "1+2+3=6"), text, "ふつうの取り込みと同じノートになる");
    [m, said, net] = await open("abc999_z"); assert.equal(net, 1, "ちがう問題を入れたら、ふつうに取り込む"); assert.match(said, /Ctrl\+A|⌘A/);
    globalThis.copiedHtml = html.replace(/href="[^"]*"/g, ""); [m] = await open("tst002_a"); assert.equal(m.first, ""); assert.equal(m.fromPage, true); assert([...app7.files.keys()].some((p) => p.startsWith("atcoder/tst002_a ")), "問題がわからなければ、入れたURLで作る");
    globalThis.copiedHtml = "<p>ふつうの文章</p>"; [m] = await open("tst001_c"); assert.equal(m.fromPage, false); globalThis.copiedHtml = ""; }

  // 計算量の目安は、設定でオフにできる
  { const app4 = makeApp(), z = new Plugin(app4); await z.onload(); z.settings.complexityHints = false; clip = ""; await z.commands["import-problem"].callback(); Modal.last.onSubmit("tst001_c"); await wait(60);
    const made = [...app4.files.values()][0]; assert(!/計算量の目安/.test(made)); assert.match(made, /\n# 考察\n\n\n## 方針\n/); assert.match(text, /\n# 考察\n\n> \[!tip\] 計算量の目安\n(?:> .*\n)+\n\n## 方針\n/); assert(!/何を求める/.test(text)); }

  // 制約 → 目安
  const lim = (t) => Object.fromEntries(I.readLimits(t));
  assert.deepEqual(lim("- $1 \\leq N \\leq 2 \\times 10^5$\n- $1\\le Q \\le 10^{5}$\n- $0 \\leq A_i \\leq 10^9$"), { N: 200000, Q: 100000 });
  assert.deepEqual(lim("頂点の個数 $N(1≦N≦100,000)$ と $Q(1≦Q≦200,000)$、$P_i(0≦P_i≦1)$"), { N: 100000, Q: 200000 });
  assert.deepEqual(lim("- $1 \\leq H, W \\leq 1000$\n- $1 \\leq |S| \\leq 2\\times 10^{5}$\n- $1 \\leq M \\leq \\min(N, 10)$"), { H: 1000, W: 1000, "|S|": 200000 });

  // 入力を受け取るコード：作ったコードを本当に動かして確かめる
  { const read = (code, input) => { const r = require("child_process").spawnSync("python3", ["-c", code + "\nimport sys, json\nrest = sys.stdin.read()\nprint(json.dumps({k: v for k, v in list(globals().items()) if k[0] != '_' and k not in ('sys', 'json', 'rest')} | ({'rest': rest} if rest else {})))"], { input, encoding: "utf8" }); assert.equal(r.status, 0, code + r.stderr); return JSON.parse(r.stdout); };
    for (const [f, inputs, want, strings] of [
      ["N\nA_1 A_2 … A_N\nB_1 B_2 … B_N", ["3\n1 2 3\n2 3 1"], { N: 3, A: [1, 2, 3], B: [2, 3, 1] }],
      ["N A_1 A_2 … A_N", ["3 5 6 7"], { N: 3, A: [5, 6, 7] }],
      ["N M\nA_1 B_1\n⋮\nA_M B_M", ["4 2\n1 2\n2 3"], { N: 4, M: 2, AB: [[1, 2], [2, 3]] }],
      ["N S", ["3 110"], { N: 3, S: "110" }, true], ["N S", ["3 10"], { N: 3, S: 10 }], ["S", ["110", "011"], { S: "110" }], ["N X S", ["3 2 ab"], { N: 3, X: 2, S: "ab" }], ["X", ["3", "1.5"], { X: 3 }],
      ["H W\nS_1\n⋮\nS_H", ["2 3\n#.#\n..."], { H: 2, W: 3, S: ["#.#", "..."] }],
      ["N M\nA_{1,1} … A_{1,M}\n⋮\nA_{N,1} … A_{N,M}\nX", ["2 2\n1 2\n4 5\n9"], { N: 2, M: 2, A: [[1, 2], [4, 5]], X: 9 }],
      ["N\nA_1 B_1\n⋮\nA_{N-1} B_{N-1}", ["3\n1 2\n2 3"], { N: 3, AB: [[1, 2], [2, 3]] }], ["N\na_0\n⋮\na_{N-1}", ["2\n5\n6"], { N: 2, a: [5, 6] }],
      ["N\nK_1 A_{1,1} … A_{1,K_1}\n⋮\nK_N A_{N,1} … A_{N,K_N}", ["2\n2 5 6\n1 7"], { N: 2, A: [[5, 6], [7]] }],
      ["Q\nquery_1\n⋮\nquery_Q", ["2\n1 5\n2"], { Q: 2, query: [[1, 5], [2]] }], ["T\ncase_1\n⋮\ncase_T", ["2\n1 2 3\n4 5 6"], { T: 2, rest: "1 2 3\n4 5 6" }],
    ]) assert.deepEqual(read(I.inputCode(f, inputs, strings), inputs[0]), want, f);
    const note = (code) => "## 入力\n\n```\nN\nA_1 … A_N\n```\n\n## 入力例 1\n\n```\n3\n1 2 3\n```\n\n# コード\n\n```python\n" + code + "```\n";
    const body = () => I.findPythonBlocks(q.app.main.view.editor.t)[0].code, added = "N = int(input())\nA = list(map(int, input().split()))";
    for (const empty of ["", "\n"]) { assert.match(await say(note(empty), "write-input"), /コードを書きました/); assert.equal(body(), added); }
    await say(note("import sys\nfrom math import gcd\n\n# 累積和\n"), "write-input"); assert.equal(body(), `import sys\nfrom math import gcd\n\n${added}\n\n# 累積和`);
    assert.match(await say(note("n = int(input())\n"), "write-input"), /もうあるようです/); assert.match(await say("```python\n```\n", "write-input"), /読み取れませんでした/); }

  // グラフとマス目を見分ける
  const E = "M\nA_1 B_1\n⋮\nA_M B_M", F = (f, d, t) => I.readFigure(f, d, t);
  const g = F("N " + E, "4 3\n1 2\n2 3\n3 4", "N 頂点 M 辺の無向グラフ"); assert.deepEqual([g.type, g.n, g.first, g.directed, g.edges.length], ["graph", 4, 1, false, 3]);
  assert.equal(F("N " + E, "4 2\n1 2\n2 3", "頂点 A_i から頂点 B_i への有向辺があります").directed, true);
  assert.equal(F("N " + E, "4 2\n1 2\n2 3", "N 人の A の点数と B の点数"), null, "グラフの話でない"); assert.equal(F("N " + E, "4 2\n1 9\n2 3", "N 個の頂点"), null, "N より大きい");
  assert.equal(F("N Q\nl_1 r_1\n⋮\nl_Q r_Q", "4 2\n1 2\n2 3", "頂点"), null, "区間の質問");
  assert.deepEqual(F("N\nP_2 P_3 … P_N", "4\n1 1 2", "根付き木").edges.map((e) => `${e.a}-${e.b}`), ["1-2", "1-3", "2-4"]);
  assert.equal(F("N M\nA_1 B_1 C_1\n⋮\nA_M B_M C_M", "3 1\n0 2 70", "都市と道路").edges[0].w, "70"); assert.equal(F("N M\nA_1 B_1 C_1\n⋮\nA_M B_M C_M", "3 1\n0 2 70", "都市と道路").first, 0);
  assert.deepEqual(F("H W\nS_1\n⋮\nS_H", "2 3\n#.#\n...", "マス").rows, [["#", ".", "#"], [".", ".", "."]]); assert.equal(F("N\nS_1\n⋮\nS_N", "2\nabc\nxyz", "文字列"), null);
  assert(F("H W\nS_1\n⋮\nS_H", "2 20\n" + ".".repeat(20) + "\n" + "#".repeat(20), "").cut); assert.equal(F("N\nA_1 … A_N", "3\n1 2 3", "頂点"), null);

  // かっこの添字（abc300_c の形）と、辺が0本の例（abc284_c の形）
  const square = "H W\nC[1][1]C[1][2]…C[1][W]\nC[2][1]C[2][2]…C[2][W]\n⋮\nC[H][1]C[H][2]…C[H][W]";
  assert.deepEqual(F(square, "2 3\n#.#\n...", "グリッド").rows, [["#", ".", "#"], [".", ".", "."]]); assert.equal(I.inputCode(square, ["2 3\n#.#\n..."]), "H, W = map(int, input().split())\nC = [input() for _ in range(H)]");
  const uv = "N M\nu_1 v_1\nu_2 v_2\n⋮\nu_M v_M"; assert.deepEqual([F(uv, "5 0", "頂点").n, F(uv, "5 0", "頂点").edges.length], [5, 0]); assert.equal(F(uv, "5 3\n1 2\n1 3\n4 5", "頂点").edges.length, 3);
  { const ea = new FakeEA(); I.drawFigures(ea, [{ name: "2", figure: F(uv, "5 0", "頂点") }]); assert.equal(Object.values(ea.elements).filter((e) => e.type === "ellipse" && Number.isFinite(e.x + e.y)).length, 5); }

  // 置き方：重ならない、交差を減らせる、何度やっても同じ
  const edges = (t) => t.split(" ").map((x) => { const [a, b] = x.split("-").map(Number); return { a, b }; });
  const gap = (p) => Math.min(...p.flatMap((a, i) => p.slice(0, i).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
  for (const [n, t, most] of [[6, "0-1 1-2 2-0 3-4 4-5 5-3", 0], [6, "0-1 1-2 2-3 3-4 4-5 5-0 0-3", 0], [8, "0-1 1-2 2-3 3-0 4-5 5-6 6-7 7-4 0-4 1-5 2-6 3-7", 2], [9, "0-1 0-2 1-3 1-4 2-5", 0], [5, "0-1 0-2 0-3 0-4 1-2 1-3 1-4 2-3 2-4 3-4", 5]]) {
    const p = I.layoutGraph(n, edges(t)); assert(p.every((q) => Number.isFinite(q.x + q.y))); assert(gap(p) >= 63, t); assert.deepEqual(I.layoutGraph(n, edges(t)), p);
    assert(I.crowding(p, edges(t).map((e) => [e.a, e.b])) < most * 10 + 9, `${t} ${I.crowding(p, edges(t).map((e) => [e.a, e.b]))}`);
  }
  { const t0 = Date.now(), big = Array.from({ length: 60 }, (_, k) => ({ a: (k * 7) % 30, b: (k * 11 + 3) % 30 })); I.layoutGraph(30, big); assert(Date.now() - t0 < 3000); console.log("30頂点60辺", Date.now() - t0, "ms"); }

  // 考察に入れる
  { const body = "N 頂点の無向グラフがあります。\n\n## 入力\n\n```\nN M\nA_1 B_1\n⋮\nA_M B_M\n```\n\n## 入力例 1\n\n```\n3 2\n1 2\n2 3\n```\n\n## 入力例 2\n\n```\n100 1\n1 2\n```\n\n# 考察\n\n- メモ\n\n## 方針\n\n- \n";
    const v = q.app.main.view = new MarkdownView({ path: "atcoder/abc1_a あ.md", basename: "abc1_a あ", parent: { path: "atcoder" } }, body); q.app.active = q.app.main;
    const run = async (cmd) => { v.editor.t = body; FakeEA.made.length = 0; const k = notices.length; await q.commands[cmd].callback(); return notices.slice(k).join("|"); };
    assert.match(await run("draw-figure"), /「Excalidraw」を入れて/); assert.equal(v.editor.t, body);
    window.ExcalidrawAutomate = { getAPI: () => new FakeEA() };
    assert.match(await run("draw-figure"), /図を入れました/); assert.match(v.editor.t, /- メモ\n\n!\[\[atcoder\/図\/abc1_a あ 図\.excalidraw\]\]\n\n## 方針/);
    const made = FakeEA.made[0], of = (type) => made.elements.filter((e) => e.type === type); assert.equal(made.theme, "dark"); assert.equal(made.silent, true);
    assert.deepEqual([of("ellipse").length, of("arrow").length, of("arrow")[0].endArrowhead], [3, 2, null], "100頂点の入力例2は省く");
    for (const e of made.elements) if (e.containerId) assert(made.elements.find((b) => b.id === e.containerId).boundElements.some((x) => x.id === e.id));
    await run("handwriting"); assert.match(v.editor.t, /abc1_a あ 手書き\.excalidraw/); assert.deepEqual(FakeEA.made[0].elements.map((e) => [e.type, e.locked]), [["rectangle", true]]); assert.equal(FakeEA.made[0].pen, "#000000");
    v.editor.t = "ふつう"; const k = notices.length; await q.commands["draw-figure"].callback(); assert.match(notices.slice(k).join(), /見つかりませんでした/);
    delete window.ExcalidrawAutomate;
    // 図のファイルを、前に作った問題ノートとまちがえない
    const app2 = makeApp({ "atcoder/図/tst001_c 図.excalidraw.md": "" }), z = new Plugin(app2); await z.onload(); clip = ""; await z.commands["import-problem"].callback(); Modal.last.onSubmit("tst001_c"); await wait(60);
    assert(app2.files.has("atcoder/tst001_c Cat & Dog： 2＾a.md")); }

  // テスト
  const S = (code, ex = "") => `---\ntime_limit: 0.1\n---\n## 入力\n\`\`\`\nN\n\`\`\`\n## 入力例1\n\`\`\`\n3\n\`\`\`\n### 出力例1\n\`\`\`\n6\n\`\`\`\n## Sample Input 2\n\`\`\`\n5\n\`\`\`\n## Sample Output 2\n\`\`\`\n10\n\`\`\`\n${ex}\n\`\`\`python\n${code}\n\`\`\`\n`;
  const st = async (code, ex) => { assert.equal(await say(S(code, ex), "test-samples"), ""); return q.results.items; };
  const status = async (code) => (await st(code)).map((i) => i.status).join();
  assert.equal(await status("print(int(input())*2)"), "AC,AC");
  assert.deepEqual((await st("print(6)", "## 入力例 自作\n```\n1\n```\n")).map((i) => [i.name, i.status]), [["1", "AC"], ["2", "WA"], ["自作", "出力"]]);
  let it = (await st("n = int(input())\n\nprint(n // 0)"))[0]; assert.equal(it.status, "RE"); assert.match(it.error, /コードの3行目/);
  it = (await st("import atcoder.nai"))[0]; assert.match(it.error, /pip install ac-library-python/);
  it = (await st("print('日本語', input())"))[0]; assert.equal(it.actual.trim(), "日本語 3");
  assert.equal(await status("while True: pass"), "TLE,TLE"); assert.equal(await status("while True: print('a'*1000)"), "OLE,OLE");
  assert.equal(fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith("problem-notes-")).length, 0);
  assert(I.sameOutput("0.3333333\n", "0.33333333333") && !I.sameOutput("1", "2") && !I.sameOutput("3.0", "3") && I.sameOutput("a  b\n", "a b"));
  q.settings.pythonPath = "/nai/python"; assert.match(await say(S("x"), "test-samples"), /設定のPythonを動かせませんでした/); q.settings.pythonPath = "";

  // コピーして開く
  const withUrl = "https://atcoder.jp/contests/abc300/tasks/abc300_c\n```python\nprint(1)\n```\n";
  assert.match(await say(withUrl, "copy-and-open"), /コピーしました/); assert.equal(clip, "print(1)");
  q.settings.openPage = "submit"; await say(withUrl, "copy-and-open");
  assert.deepEqual(opened, ["https://atcoder.jp/contests/abc300/tasks/abc300_c", "https://atcoder.jp/contests/abc300/submit?taskScreenName=abc300_c"]);
  assert.match(await say("no url\n```python\nx\n```", "copy-and-open"), /URL/); assert.match(await say("x", "copy-and-open"), /コードブロック/);
  console.log("unit OK");
})();

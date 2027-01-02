# Problem Notes for AtCoder

AtCoderの問題をObsidianのノートにして、考察を残しながら解くためのプラグインです。

> **いま試験中です。** 正式な公開の前なので、機能や使い方が変わることがあります。

> **非公式のプラグインです。** AtCoder株式会社とは関係ありません。不具合や質問は、AtCoderではなくこのリポジトリのIssuesへお願いします。

*An unofficial Obsidian plugin for solving AtCoder problems in your notes. The interface is in Japanese. See [In English](#in-english).*

## できること

- **問題の取り込み**：問題のURLか `abc300_c` のような問題IDから、問題文とサンプルの入ったノートを作ります
- **考察の手伝い**：制約から計算量の目安を出します。AIは使っていません。設定でオフにできます
- **グラフとマス目の図**：グラフやマス目の問題なら、入力例からExcalidrawの図を作ります。プラグイン「Excalidraw」が必要です
- **手書きの考察**：「手書きノートを作る」を押すと、白紙の図が「考察」に入ります。Obsidian Syncなどで同期していれば、iPadで開いて手で描けます。PCとiPadの両方にプラグイン「Excalidraw」が必要です
- **入力コードの自動生成**：入力形式から `A = list(map(int, input().split()))` のような受け取りコードを作ります。AIは使っていません
- **短縮入力**：Pythonのコードブロックで `li` と打ってTabを押すと、`list(map(int, input().split()))` に広がります。設定で自分のものに変えられます
- **サンプルのテスト**：ノートに書いたPythonのコードを、サンプル全部でまとめて試します
- **記録と集計**：解いた問題の数や、問題の種類ごとの結果、復習する問題を1つのノートで見られます
- **提出の準備**：コードをコピーして、AtCoderのページを開きます。貼り付けと提出は自分でします

## 対応している環境

| | |
|---|---|
| OS | Windows 11。MacとLinuxは未確認です |
| Obsidian | 1.7.2以降のデスクトップ版。スマホ、タブレットでは使えません |
| 言語 | Pythonだけ。テストにはPython 3のインストールが必要です |

## 使い方

1. 右側のパネルで「問題を取り込む」を押し、問題のURLを入れます。先にURLをコピーしておくと、最初から入っています
2. ノートの「考察」と「方針」を書きます。「入力コードを書く」を押すと、入力を受け取るコードが入ります
3. ` ```python ` のコードブロックにコードを書いて、「テスト」を押します
4. 「コードをコピーしてAtCoderを開く」を押して、提出フォームに貼り付けて提出します

はじめてオンにすると、右側にパネルが開きます。閉じたあとは、左端のアイコンか、コマンドパレットの「Problem Notes for AtCoder: パネルを開く」で開けます。

### 問題文とコードを並べる

「並べて見る」を押すと、左に問題文、右にコードが開きます。どちらも同じノートなので、片方に書いたことはもう片方にも出ます。もう一度押すと1つに戻ります。設定で、取り込むたびに並べて開くこともできます。

### グラフやマス目を図にする

入力例がグラフかマス目の問題では、パネルに「グラフを描く」か「マス目を描く」が出ます。押すと、ノートと同じ場所の「図」フォルダにExcalidrawのファイルを作り、「考察」に入れます。

- グラフは、丸を動かすと線もついてきます。木は上から下へ、有向グラフは矢印、重みつきは線の上に数字で描きます
- 頂点が30個、辺が60本までの入力例を、3つまで描きます。マス目は左上の15×15までです
- 同じ線の2本目と、自分自身への線は描きません
- グラフかどうかは、入力形式と問題文の言葉から判断しています。ボタンが出ないときは、コマンドパレットの「グラフやマス目を描く」も試してください

### 結果を記録して、復習する

提出したあと、パネルの「結果」で記録します。

- **自力AC**：自分で解けた
- **解説AC**：解説を見て解けた。1週間後に、集計ノートの「復習する問題」に出ます
- **あとで**：まだ解けていない

復習で解けたら「自力AC」を押すと、「復習AC」に変わります。記録はノートのプロパティ（`status`、`solved`、`review`）に入るので、ObsidianのベースやDataviewでも使えます。

最初の問題を取り込むと、同じフォルダに「📊 集計」というノートができます。パネルの「集計を見る」でも開けます。名前や場所は変えてもかまいません。集計が出るのはPC版のObsidianだけです。

集計には、プロパティの `url` に問題のURLがあるノートが、フォルダに関係なく全部出ます。

### 短縮入力

| 打つ言葉 | Tabを押したあと |
|---|---|
| `ii` | `int(input())` |
| `mi` | `map(int, input().split())` |
| `li` | `list(map(int, input().split()))` |
| `si` | `input().split()` |
| `lli` | `[list(map(int, input().split())) for _ in range()]` |

### 自分のテストを足す

ノートに見出しとコードブロックを足すと、一緒にテストします。出力例はなくてもかまいません。

````markdown
## 入力例 自作

```
5
```

## 出力例 自作

```
10
```
````

### コンテスト中の問題を取り込む

コンテスト中など、ログインが必要なページは、URLだけでは取り込めません。次のようにしてください。

1. ブラウザで問題ページを開き、全部選んで（Ctrl+A、Macは⌘A）コピー（Ctrl+C、Macは⌘C）します
2. Obsidianで「問題を取り込む」を押し、「ノートを作る」を押します

うまくいかないときは、コマンドパレットの「問題文を自分で貼るノートを作る」を使ってください。サンプルを貼れば、テストも使えます。

## 知っておいてほしいこと

- **ネット接続**：問題を取り込むときだけ、`atcoder.jp` の問題ページを1ページ読みます。まとめて取り込む機能はなく、もうノートがある問題は読み直しません。利用状況の送信はしていません
- **プログラムの実行**：「テスト」を押すと、ノートのコードをPCのPythonで実行します。ふつうのプログラムと同じことができるので、中身のわからないコードは実行しないでください
- **vaultの外のファイル**：テスト中だけ、PCの一時フォルダにコードを置きます。終わると消します
- **クリップボード**：「問題を取り込む」と「問題文を自分で貼るノートを作る」を使うときに読み、問題のURL、問題ID、コピーした問題ページがあれば使います。提出の準備では、コードをコピーします
- **ログインと提出**：AtCoderのログイン情報は扱いません。自動で提出することもありません
- **問題文の扱い**：問題文の著作権は、AtCoderや作問者にあります。取り込んだノートは自分用にして、公開しないでください
- **コンテスト中**：その時点のAtCoderのルールを確認して、自分の判断で使ってください

### テスト結果の見方

- 時間はPCのPythonで測っています。AtCoderのPyPyとは速さがちがうので、目安にしてください
- 答えが何通りもある問題では、正しくてもWAと出ることがあります
- 計算量の目安は、制約の文字と上限から決まった表で出しています。問題によっては当てはまりません

## 入れ方

正式に公開すると、Releasesにファイルを置きます。

Releasesから `main.js`、`manifest.json`、`styles.css` をダウンロードして、vaultの `.obsidian/plugins/problem-notes-for-atcoder/` に入れます。Obsidianを開き直し、設定の「コミュニティプラグイン」でオンにしてください。

## 不具合を見つけたら

Issuesに、次のことを書いてください。

- OS、Obsidian、Pythonのバージョン
- 問題のURL
- やったことと、出たメッセージ

問題文は貼らないでください。

## In English

Problem Notes for AtCoder turns an AtCoder problem into an Obsidian note, gives rule-based complexity hints, and runs your Python code against the samples on your own computer. The interface and the imported statements are in Japanese. This plugin is not affiliated with AtCoder Inc.

- **Network:** reads one problem page from `atcoder.jp` each time you import a problem. No telemetry.
- **Running code:** the test button runs the code in your note with your local Python 3. Only run code you trust.
- **Files outside the vault:** your code is written to the system temporary folder during a test, then deleted.
- **Clipboard:** read when you open the import or blank-note dialog, to fill in a problem URL or ID. Written when you copy your code for submission.
- **Account:** the plugin never handles your AtCoder login and never submits for you.

## ライセンス

[MIT](LICENSE)

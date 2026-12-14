# AGENTS.md

## コードコメントを書かない

このリポジトリでは、コードにコメントを書かないでください。対象は TS / TSX / JS / MJS / CSS と、YAML などの設定ファイルです。JSDoc と JSX の `{/* */}` も含みます。

意図は、名前、型、テスト、コミットメッセージ、PR の説明に書いてください。コメントは実装と一緒に更新されず、古い説明が残りやすいためです。

例外は 2 つです。

- oxlint の抑制コメント（`oxlint-disable`、`oxlint-disable-next-line`、`oxlint-disable-line`、`oxlint-enable`）。ルールを抑制するしかない場面に限り、理由はコミットメッセージに書きます
- GitHub Actions の `uses: owner/action@<sha> # vX.Y.Z` の版注記。Renovate が digest を更新するときに読みます

blog/ 配下の JS / TS は、`vp check` の lint（`blog/lint-plugins/no-comments.ts`）がコメントを error にします。YAML は lint の対象外なので、この規約だけで守ります。

## 規約と、それを強制するもの

同じ間違いが 2 回起きたら、直すだけで終わらせず、この表に行を足します。強制する手段は、構造で消す、型か lint か CI で止める、テストで止める、文書に書く、の順に選びます。間違いが起きえなくなった規約は、表から消します。

検査は、手元でも CI でも `blog/` で `vp test` と `vp check` を実行します。

| 規約 | 強制するもの |
| --- | --- |
| catalog にある依存は、どの `package.json` でも `catalog:` で書く | `apps/main/scripts/toolchain.test.ts` |
| `pnpm-workspace.yaml` の overrides の vite と vitest は、vite-plus が同梱する版と同じにする | `apps/main/scripts/toolchain.test.ts` |
| Zed のタスクはシェルを起動せず、引数に空白を入れない。ロジックは `apps/main/scripts/` の TypeScript に書く | `apps/main/scripts/zed-tasks.test.ts` |
| client と worker の両方で使う値は、`packages/analytics/src/event.ts` に 1 つだけ書く | なし（判断） |
| `index.html` のテーマ初期化は、`dark-mode.ts` と同じキーとクラスを使う | `apps/main/src/pages/dark-mode.test.ts` |
| `@blog/analytics` は、`apps/main/src/analytics.ts` と `apps/main/worker/` からだけ読む | lint の `no-restricted-imports` |
| スタイルは semantic token と textStyle で書く | Panda の `strictTokens` と、lint の `panda/no-escape-hatch` |
| ファイル名はケバブケースにする | lint の `unicorn/filename-case` |
| 整形してからコミットする | pre-commit の `vp check --fix` と、CI の `vp check` |
| JS / TS にコメントを書かない | lint の `blog/no-comments` |
| YAML や CSS などにコメントを書かない | なし（判断） |

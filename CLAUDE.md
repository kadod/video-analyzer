# video-analyzer

動画をURL/ファイルで渡すとAIが中身を分析するCLI & MCP Server。

## 技術スタック
- TypeScript (strict mode)
- tsup (ESM + CJS デュアルビルド)
- vitest (テスト)
- commander (CLI)
- zod (バリデーション)

## システム依存（brew install が必要）
- yt-dlp: 動画ダウンロード
- ffmpeg: フレーム抽出 + 音声抽出
- whisper-cpp: 音声文字起こし（ローカル、無料）

## ディレクトリ構造
src/
├── types/          型定義（全レイヤーの契約）→ docs/architecture.md §型定義
├── download/       ダウンロード層 → docs/architecture.md §ダウンロード
├── extract/        抽出層（ffmpeg + whisper-cpp）→ docs/architecture.md §抽出
├── plugins/        AIモデルプラグイン → docs/plugin-guide.md
│   └── prompt-builder.ts  タイムスタンプ付きプロンプト構築
├── core/           パイプライン → docs/architecture.md §パイプライン
│   └── pipeline.ts  チャンク並列分析エンジン
├── format/         出力フォーマッター → docs/architecture.md §出力
├── utils/          共通ユーティリティ
├── cli.ts          CLIエントリポイント → docs/architecture.md §CLI
├── mcp.ts          MCP Serverエントリポイント → docs/architecture.md §MCP
└── index.ts        ライブラリエクスポート

## 並列チャンク分析パイプライン（性能目標）

### アーキテクチャ
長い動画（3分以上）を2分チャンクに分割し、全工程を並列実行:
1. フレーム抽出: 全チャンクを Promise.all で並列抽出
2. API呼び出し: 全チャンクを Promise.all で並列送信
3. 結果マージ: 時系列順に統合

### 性能指標（13分動画実測値）
- フレーム数: 196枚（7チャンク × 28枚）
- フレーム抽出: 28秒（7並列）
- API呼び出し: 87秒（7並列）
- 合計: 115秒
- 比較: 逐次82フレームで112秒 → フレーム2.4倍で時間同等

### フレーム抽出戦略
- シーン変化検出: ffmpeg select='gt(scene,0.3)' で画面遷移を自動検出
- 均一補間: シーン変化点間のギャップを均等に埋める
- リサイズ: 1280px幅でトークン節約（3024px→1280px で70%削減）
- タイムスタンプ付き: 各フレームに [MM:SS] を付けてAIに時系列を伝達

### フレーム数のデフォルト
| 動画の長さ | フレーム数 |
|-----------|----------|
| ≤30秒     | 10       |
| ≤1分      | 20       |
| ≤3分      | 40       |
| ≤10分     | 80       |
| ≤30分     | 120      |
| >30分     | 150      |

チャンク並列時: 各チャンクに均等配分（例: 200フレーム ÷ 7チャンク = 28/チャンク）

## docs/ への参照
- docs/architecture.md — 全パイプラインの設計。型定義、各層の責務、データフロー
- docs/conventions.md — コーディング規約。命名、エラー処理、非同期パターン
- docs/mistakes.md — ミス記録。間違えたら必ずここに書く
- docs/plugin-guide.md — プラグインの追加方法。インターフェース、登録、テスト

## 絶対ルール（違反するな）
1. 全ての公開関数にzodバリデーションを入れろ
2. エラーは必ず remediation メッセージ付きのカスタムエラーを使え
3. 一時ファイルは必ず finally で削除しろ
4. プラグインは plugin-registry.ts 経由でしか呼ぶな（直接importするな）
5. child_process は必ず timeout 付きで実行しろ（デフォルト5分）
6. API keyは環境変数からのみ取得。ハードコードするな
7. console.log は使うな。utils/logger.ts を使え
8. any 型は禁止。unknown を使え
9. フレーム密度は分析品質を直接決める。長い動画ほどフレーム数を増やせ
10. DashScope の sk-sp- キーは coding-intl エンドポイントを使え

## テスト
npm run test          全テスト
npm run test:unit     ユニットテスト
npm run test:e2e      E2Eテスト（要: API key + whisper-cpp + ffmpeg）

## ビルド & 実行
npm run build         tsupでビルド
npm run dev           開発モード
npx video-analyzer "URL" -p "プロンプト"   CLI実行
npx video-analyzer --mcp                   MCP Server起動

## npm公開
npm version patch && npm publish

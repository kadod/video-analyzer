# Conventions

## ファイル命名
- ケバブケース: `url-detector.ts`, `gemini-plugin.ts`
- テスト: `xxx.test.ts`（同ディレクトリに配置）
- 型定義: `src/types/` に集約

## 命名規則
- 関数: camelCase（`extractFrames`, `transcribeAudio`）
- 型/インターフェース: PascalCase（`VideoFile`, `ModelPlugin`）
- 定数: UPPER_SNAKE_CASE（`MAX_FRAMES`, `DEFAULT_TIMEOUT`）
- 環境変数キー: UPPER_SNAKE_CASE（`GEMINI_API_KEY`）

## エラー処理
- 全てのエラーは src/types/errors.ts のカスタムエラーを使う
- 各エラーに remediation（修正方法）を必ず付ける
- 外部コマンド（ffmpeg, whisper-cpp, yt-dlp）が見つからない場合:
  → インストール方法を remediation に書く
- API keyが無い場合:
  → 環境変数名と設定方法を remediation に書く
- whisper-cppが無い場合だけ特別: エラーにせず警告で続行

## 非同期パターン
- async/await を使う（.then チェーンは禁止）
- 並列実行は Promise.all を使う
- child_process は promisify(exec) で使う
- 全ての外部コマンドに timeout を設定（デフォルト: 5分 = 300000ms）

## import
- Node.js組み込み: `import { exec } from "node:child_process"`（node: prefix必須）
- 相対import: `./` or `../`
- バレルexport（index.ts）は src/直下のみ

## 型
- any 禁止 → unknown を使う
- as キャスト最小限 → zod でパース
- 全ての公開関数の引数を zod schema でバリデーション

## テスト
- vitest を使用
- ユニットテスト: モック使用、API呼び出しなし
- E2Eテスト: 実際のAPI呼び出し、`test:e2e` でのみ実行
- 外部依存（ffmpeg, whisper-cpp）のテスト: child_process をモック

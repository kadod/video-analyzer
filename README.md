# video-analyzer

動画をURL/ファイルで渡すとAIが中身を分析するCLI & MCP Server。

長い動画をチャンク分割して**並列分析**するため、フレーム数を増やしても処理時間が伸びない。

## 特徴

- **並列チャンク分析** — 長い動画を2分チャンクに分割、フレーム抽出もAPI呼び出しも全並列
- **シーン変化検出** — ffmpegで画面遷移を自動検出、重要な瞬間を逃さない
- **マルチモデル対応** — Gemini / Claude / OpenAI / Qwen / Grok / Groq / Together / Mistral
- **MCP Server** — Claude Codeから直接呼び出し可能
- **ローカル文字起こし** — whisper-cpp で無料・オフライン音声認識

## インストール

```bash
npm install -g video-analyzer
```

### システム依存（必須: ffmpeg、推奨: yt-dlp, whisper-cpp）

```bash
brew install ffmpeg        # フレーム抽出（必須）
brew install yt-dlp        # URL動画ダウンロード
brew install whisper-cpp   # 音声文字起こし（無料・ローカル）
```

## 使い方

### 基本

```bash
# ローカルファイル
video-analyzer /path/to/video.mp4

# YouTube URL
video-analyzer "https://youtube.com/watch?v=xxx"

# プロンプト指定
video-analyzer video.mp4 -p "この動画のポイントを3つ挙げて"
```

### モデル選択

```bash
# Gemini（デフォルト、動画ネイティブ理解）
export GEMINI_API_KEY=your_key
video-analyzer video.mp4 -m gemini

# Qwen 3.5 Plus
export QWEN_API_KEY=your_key
video-analyzer video.mp4 -m qwen

# Claude
export ANTHROPIC_API_KEY=your_key
video-analyzer video.mp4 -m claude

# OpenAI GPT-4o
export OPENAI_API_KEY=your_key
video-analyzer video.mp4 -m openai

# 利用可能なモデル一覧
video-analyzer --list-models
```

### 出力形式

```bash
# JSON（デフォルト）
video-analyzer video.mp4 -f json

# Markdown
video-analyzer video.mp4 -f markdown

# ファイルに出力
video-analyzer video.mp4 -o result.md -f markdown
```

### オプション一覧

```
video-analyzer <source> [options]

Arguments:
  source                  動画URL or ファイルパス

Options:
  -p, --prompt <text>     分析プロンプト（デフォルト: "この動画の内容を詳しく説明してください"）
  -m, --model <name>      モデル指定（gemini/claude/openai/qwen/grok/groq/together/mistral/custom）
  -f, --format <type>     出力形式（json/markdown）デフォルト: json
  -n, --frames <number>   抽出フレーム数（デフォルト: 動画長に応じて自動決定）
  -l, --language <lang>   分析言語（デフォルト: ja）
  -o, --output <path>     出力ファイルパス（省略時: stdout）
  --no-audio              音声文字起こしをスキップ
  --whisper-model <size>  Whisperモデル（tiny/base/small）デフォルト: base
  --base-url <url>        カスタムOpenAI互換エンドポイント
  --api-key <key>         API key（環境変数推奨）
  --list-models           利用可能なモデル一覧を表示
  --verbose               詳細ログ
  --mcp                   MCP Serverモードで起動
```

## MCP Server（Claude Code連携）

### 設定

`~/.claude/claude_desktop_config.json` に追加:

```json
{
  "mcpServers": {
    "video-analyzer": {
      "command": "npx",
      "args": ["-y", "video-analyzer", "--mcp"]
    }
  }
}
```

### 利用可能なツール

| ツール | 説明 |
|--------|------|
| `analyze_video` | 動画を分析してAI解説を生成 |
| `get_video_info` | メタデータのみ取得（軽量） |
| `list_models` | 利用可能なモデル一覧 |

## 対応プラットフォーム

| プラットフォーム | 方式 |
|-----------------|------|
| YouTube | yt-dlp ダウンロード |
| TikTok | yt-dlp ダウンロード |
| X/Twitter | yt-dlp ダウンロード |
| Instagram | yt-dlp ダウンロード |
| ローカルファイル | 直接読み込み (.mp4, .webm, .mkv, .avi, .mov) |

## 対応モデル

| プリセット | 環境変数 | 方式 | 代表モデル |
|-----------|---------|------|-----------|
| gemini | `GEMINI_API_KEY` | ネイティブ動画 | gemini-2.0-flash |
| claude | `ANTHROPIC_API_KEY` | フレーム分析 | claude-sonnet-4 |
| openai | `OPENAI_API_KEY` | フレーム分析 | gpt-4o |
| qwen | `QWEN_API_KEY` | フレーム分析 | qwen3.5-plus |
| grok | `XAI_API_KEY` | フレーム分析 | grok-2-vision |
| groq | `GROQ_API_KEY` | フレーム分析 | llama-3.2-90b-vision |
| together | `TOGETHER_API_KEY` | フレーム分析 | Llama-3.2-Vision |
| mistral | `MISTRAL_API_KEY` | フレーム分析 | pixtral-12b |
| custom | `CUSTOM_API_KEY` + `--base-url` | フレーム分析 | 任意 |

## ライブラリとして使う

```typescript
import { analyze } from "video-analyzer"

const result = await analyze("/path/to/video.mp4", "動画の要約をして", {
  model: "qwen",
  format: "json",
  noAudio: true,
})

console.log(result.summary)
console.log(result.details)
```

## 開発

```bash
git clone https://github.com/kadotani/video-analyzer.git
cd video-analyzer
npm install
npm run build
npm run test:unit
```

## ライセンス

MIT

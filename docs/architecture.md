# Architecture

## パイプライン全体図

入力 → ダウンロード → 抽出 → AI分析 → フォーマット → 出力
                        ↓
            ┌─ 映像: ffmpeg フレーム抽出
            └─ 音声: whisper-cpp 文字起こし
            （並列実行: Promise.all）

Gemini選択時: 抽出ステップ全スキップ（ネイティブ動画理解）

## §型定義（src/types/）

### video.ts
- VideoSource: { type: "url" | "file", value: string }
- VideoMetadata: { title, duration, platform, resolution, ... }
- VideoFile: { path: string, metadata: VideoMetadata }

### analysis.ts
- AnalysisRequest: { video: VideoFile, prompt: string, options: AnalysisOptions }
- AnalysisOptions: { model?, format?, maxFrames?, language?, noAudio?, whisperModel? }
- AnalysisResult: { summary: string, details: string, transcript?: string, metadata: VideoMetadata, model: string, tokenUsage: TokenUsage }

### plugin.ts
- Capability: "native_video" | "frame_analysis"
- ModelPlugin インターフェース:
  - name: string
  - capabilities: Capability[]
  - needsTranscript: boolean（trueならWhisper文字起こしを渡す）
  - isAvailable(): boolean（API keyの存在チェック）
  - analyze(request): Promise<AnalysisResult>
- ExtractedFrames: { frames: { timestamp: number, base64: string }[], totalFrames: number }
- Transcript: { segments: { start: number, end: number, text: string }[], fullText: string, language: string }

### output.ts
- OutputFormat: "json" | "markdown"
- Formatter: { format(result: AnalysisResult): string }

### errors.ts
- VideoAnalyzerError（基底）
  - DownloadError: "yt-dlp が見つかりません → brew install yt-dlp"
  - ExtractionError: "ffmpeg が見つかりません → brew install ffmpeg"
  - TranscriptionError: "whisper-cpp が見つかりません → brew install whisper-cpp（音声なしで続行します）"
  - AnalysisError: "API key が設定されていません → export GEMINI_API_KEY=xxx"
  - PluginNotFoundError: "指定されたモデルが見つかりません → video-analyzer --list-models"
  全エラーに remediation: string を持たせる

## §ダウンロード（src/download/）

### url-detector.ts
URLからプラットフォームを自動判定:
- YouTube: youtube.com, youtu.be
- TikTok: tiktok.com, vm.tiktok.com
- X/Twitter: x.com, twitter.com
- Instagram: instagram.com
- その他: 汎用URLとして処理
- ファイルパス: ローカルファイルとして処理

### ytdlp-downloader.ts
- ytdlp-nodejs パッケージを使用
- 最高品質で一時ディレクトリにダウンロード
- メタデータ（タイトル、長さ等）も取得
- タイムアウト: 10分

### local-file.ts
- ファイル存在チェック
- 対応フォーマット確認: .mp4, .webm, .mkv, .avi, .mov
- ffprobeでメタデータ取得

## §抽出（src/extract/）

### ffmpeg-extractor.ts
映像からフレーム画像を抽出:

戦略1: uniform（デフォルト）
- 動画の長さ / maxFrames = 抽出間隔
- デフォルト: 10フレーム（短い動画）〜30フレーム（長い動画）

戦略2: keyframe
- -vf "select=eq(pict_type,I)" でキーフレームのみ
- シーン変化が多い動画向き

出力: Base64エンコードしたJPEG画像の配列
各フレームにタイムスタンプ付き

### whisper-transcriber.ts
音声を文字起こし（whisper-cpp、ローカル実行、無料）:

手順:
1. ffmpeg で動画から音声トラック抽出 → 16kHz WAV（whisper-cppの要求）
   `ffmpeg -i video.mp4 -ar 16000 -ac 1 -c:a pcm_s16le audio.wav`
2. whisper-cpp で文字起こし実行
   `whisper-cpp -f audio.wav -m <model_path> -ojf -l auto`
   - -ojf: JSON形式で出力（segments付き）
   - -l auto: 言語自動検出
3. JSON出力をパース → Transcript型に変換

モデルサイズ（--whisper-model フラグで選択）:
- tiny: 最速（10分音声→10秒）、精度低め
- base: バランス（10分音声→20秒）← デフォルト
- small: 高精度（10分音声→38秒）

whisper-cppが未インストールの場合:
→ 警告ログを出して音声なしで続行（graceful degradation）
→ エラーにはしない

モデルファイルの場所:
- brew: /opt/homebrew/share/whisper-cpp/models/
- 自動ダウンロード: 初回実行時にHugging Faceから取得

## §プラグイン（src/plugins/）→ 詳細は docs/plugin-guide.md

3種のプラグイン:
1. gemini-plugin: Gemini専用SDK、ネイティブ動画理解
2. claude-plugin: Anthropic SDK、フレーム+文字起こし
3. openai-compat-plugin: OpenAI互換API、base_url切替で全プロバイダ対応

プラグイン選択ロジック（plugin-registry.ts）:
1. --model 指定あり → そのプラグインを使用
2. 指定なし → isAvailable() が true のプラグインから、native_video 優先で選択
3. 見つからない → PluginNotFoundError（利用可能なモデル一覧を表示）

## §パイプライン（src/core/pipeline.ts）

```typescript
async function analyze(source: VideoSource, options: AnalysisOptions): Promise<AnalysisResult> {
  // 1. ダウンロード
  const video = await download(source)

  // 2. プラグイン選択
  const plugin = registry.resolve(options.model)

  // 3. 抽出（プラグインのcapabilityに応じて）
  if (plugin.capabilities.includes("native_video")) {
    // Gemini: 抽出スキップ、動画ファイルを直接渡す
  } else {
    // フレーム抽出 + Whisper を並列実行
    const [frames, transcript] = await Promise.all([
      extractFrames(video, options),
      options.noAudio ? null : transcribe(video, options)
    ])
  }

  // 4. AI分析
  const result = await plugin.analyze({ video, frames, transcript, prompt, options })

  // 5. フォーマット
  return formatResult(result, options.format)

  // finally: 一時ファイル削除
}
```

## §出力（src/format/）

### json-formatter.ts
```json
{
  "video": { "title": "...", "duration": 120, "platform": "youtube", "url": "..." },
  "analysis": { "summary": "...", "details": "..." },
  "transcript": { "fullText": "...", "segments": [...], "language": "ja" },
  "model": { "name": "gemini-2.0-flash", "plugin": "gemini", "tokenUsage": {} },
  "metadata": { "framesAnalyzed": 10, "processingTime": 5.2 }
}
```

### markdown-formatter.ts
```markdown
# 動画タイトル

## 概要
要約テキスト...

## 詳細分析
詳細テキスト...

## 文字起こし
文字起こしテキスト...

---
モデル: gemini-2.0-flash | フレーム: 10枚 | 処理時間: 5.2秒
```

## §CLI（src/cli.ts）

```
video-analyzer <source> [options]

Arguments:
  source                  動画URL or ファイルパス

Options:
  -p, --prompt <text>     分析プロンプト（デフォルト: "この動画の内容を詳しく説明してください"）
  -m, --model <name>      モデル指定（gemini/claude/openai/qwen/grok/groq/together/mistral/custom）
  -f, --format <type>     出力形式（json/markdown）デフォルト: json
  -n, --frames <number>   抽出フレーム数（デフォルト: 10）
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

## §MCP Server（src/mcp.ts）

3ツール:
- analyze_video(source, prompt?, model?, format?, frames?, language?, noAudio?)
- get_video_info(source) — メタデータのみ（軽量）
- list_models() — 利用可能なモデル一覧

Claude Code設定:
```json
{ "video-analyzer": { "command": "npx", "args": ["-y", "video-analyzer", "--mcp"] } }
```

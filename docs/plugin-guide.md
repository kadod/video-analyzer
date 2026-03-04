# Plugin Guide

## プラグインアーキテクチャ

3種類のプラグイン:

### 1. gemini-plugin（専用SDK）
- パッケージ: @google/genai
- 方式: ネイティブ動画アップロード（File API）
- capabilities: ["native_video"]
- needsTranscript: false（Geminiが音声も理解する）
- 環境変数: GEMINI_API_KEY

動画アップロード手順:
1. genai.files.upload(videoPath) でアップロード
2. model.generateContent([video, prompt]) で分析
3. Geminiが映像+音声を同時に理解して回答

### 2. claude-plugin（専用SDK）
- パッケージ: @anthropic-ai/sdk
- 方式: フレーム画像（base64）+ 文字起こしテキスト
- capabilities: ["frame_analysis"]
- needsTranscript: true
- 環境変数: ANTHROPIC_API_KEY

メッセージ構築:
```typescript
messages: [{
  role: "user",
  content: [
    { type: "text", text: `文字起こし:\n${transcript.fullText}\n\n${prompt}` },
    ...frames.map(f => ({
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: f.base64 }
    }))
  ]
}]
```

### 3. openai-compat-plugin（汎用、OpenAI互換API）
- パッケージ: openai（公式SDK）
- 方式: フレーム画像（base64 data URL）+ 文字起こしテキスト
- capabilities: ["frame_analysis"]
- needsTranscript: true

**base_urlを変えるだけで全プロバイダ対応:**

| プリセット名 | base_url | 環境変数 | 代表モデル |
|-------------|----------|---------|-----------|
| openai | https://api.openai.com/v1 | OPENAI_API_KEY | gpt-4o |
| qwen | https://dashscope-intl.aliyuncs.com/compatible-mode/v1 | QWEN_API_KEY | qwen3.5-plus |
| grok | https://api.x.ai/v1 | XAI_API_KEY | grok-2-vision-latest |
| groq | https://api.groq.com/openai/v1 | GROQ_API_KEY | llama-3.2-90b-vision |
| together | https://api.together.xyz/v1 | TOGETHER_API_KEY | meta-llama/Llama-3.2-Vision |
| mistral | https://api.mistral.ai/v1 | MISTRAL_API_KEY | pixtral-12b |
| custom | ユーザー指定（--base-url） | CUSTOM_API_KEY | 任意 |

メッセージ構築（全プロバイダ共通フォーマット）:
```typescript
messages: [{
  role: "user",
  content: [
    { type: "text", text: `文字起こし:\n${transcript.fullText}\n\n${prompt}` },
    ...frames.map(f => ({
      type: "image_url",
      image_url: { url: `data:image/jpeg;base64,${f.base64}` }
    }))
  ]
}]
```

## 新しいプロバイダの追加方法

### OpenAI互換の場合（最も簡単）
openai-compat-plugin の PRESETS に1行追加するだけ:
```typescript
newProvider: { baseUrl: "https://api.newprovider.com/v1", envKey: "NEW_API_KEY", defaultModel: "model-name" }
```

### 専用SDKが必要な場合
1. src/plugins/ に `new-plugin.ts` を作成
2. ModelPlugin インターフェースを実装
3. plugin-registry.ts に登録
4. この docs/plugin-guide.md を更新
5. テスト追加

## プラグインインターフェース

```typescript
interface ModelPlugin {
  name: string
  capabilities: Capability[]
  needsTranscript: boolean
  isAvailable(): boolean
  analyze(request: PluginRequest): Promise<AnalysisResult>
}

interface PluginRequest {
  video: VideoFile
  frames?: ExtractedFrames    // frame_analysis の場合
  transcript?: Transcript     // needsTranscript の場合
  prompt: string
  options: AnalysisOptions
}
```

## plugin-registry.ts の責務

1. 全プラグインを登録（起動時）
2. resolve(modelName?) でプラグイン選択
   - 名前指定あり → 該当プラグイン
   - なし → isAvailable() && native_video 優先
3. listAvailable() で利用可能なモデル一覧

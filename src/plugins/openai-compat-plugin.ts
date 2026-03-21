import { AnalysisError } from "../types/index.js"
import type { AnalysisResult, Capability, ModelPlugin, PluginRequest } from "../types/index.js"
import { logger } from "../utils/logger.js"
import { buildFrameAnalysisMessages } from "./prompt-builder.js"

interface Preset {
  baseUrl: string
  envKey: string
  defaultModel: string
}

const PRESETS: Record<string, Preset> = {
  openai: {
    baseUrl: "https://api.openai.com/v1",
    envKey: "OPENAI_API_KEY",
    defaultModel: "gpt-4o",
  },
  qwen: {
    baseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
    envKey: "QWEN_API_KEY",
    defaultModel: "qwen3.5-plus",
  },
  grok: {
    baseUrl: "https://api.x.ai/v1",
    envKey: "XAI_API_KEY",
    defaultModel: "grok-2-vision-latest",
  },
  groq: {
    baseUrl: "https://api.groq.com/openai/v1",
    envKey: "GROQ_API_KEY",
    defaultModel: "llama-3.2-90b-vision",
  },
  together: {
    baseUrl: "https://api.together.xyz/v1",
    envKey: "TOGETHER_API_KEY",
    defaultModel: "meta-llama/Llama-3.2-Vision",
  },
  mistral: {
    baseUrl: "https://api.mistral.ai/v1",
    envKey: "MISTRAL_API_KEY",
    defaultModel: "pixtral-12b",
  },
  ollama: {
    baseUrl: "http://localhost:11434/v1",
    envKey: "OLLAMA_AVAILABLE",
    defaultModel: "qwen2.5vl:7b",
  },
  custom: {
    baseUrl: "",
    envKey: "CUSTOM_API_KEY",
    defaultModel: "default",
  },
}

export class OpenAICompatPlugin implements ModelPlugin {
  readonly capabilities: Capability[] = ["frame_analysis"]
  readonly needsTranscript = true
  readonly name: string
  private readonly preset: Preset

  constructor(presetName: string, customBaseUrl?: string) {
    this.name = presetName
    const preset = PRESETS[presetName]
    if (!preset) {
      throw new AnalysisError(
        `不明なプリセット: ${presetName}`,
        `利用可能なプリセット: ${Object.keys(PRESETS).join(", ")}`,
      )
    }
    this.preset = { ...preset }
    if (customBaseUrl) {
      this.preset.baseUrl = customBaseUrl
    }
  }

  isAvailable(): boolean {
    // Ollama doesn't need API key - just check if server is likely running
    if (this.name === "ollama") return true
    return !!process.env[this.preset.envKey]
  }

  async analyze(request: PluginRequest): Promise<AnalysisResult> {
    const apiKey = this.name === "ollama"
      ? "ollama"
      : (request.options.apiKey ?? process.env[this.preset.envKey])
    if (!apiKey) {
      throw new AnalysisError(
        `${this.preset.envKey} が設定されていません`,
        `export ${this.preset.envKey}=your_key を実行してください`,
      )
    }

    if (!request.frames || request.frames.frames.length === 0) {
      throw new AnalysisError(
        "フレームが抽出されていません",
        "ffmpeg がインストールされているか確認してください → brew install ffmpeg",
      )
    }

    let baseURL = request.options.baseUrl ?? this.preset.baseUrl

    // sk-sp- keys are Alibaba Cloud Coding Plan keys → use coding endpoint
    if (this.name === "qwen" && apiKey.startsWith("sk-sp-") && !request.options.baseUrl) {
      baseURL = "https://coding-intl.dashscope.aliyuncs.com/v1"
      logger.debug("Using DashScope Coding Plan endpoint for sk-sp- key")
    }

    if (!baseURL) {
      throw new AnalysisError(
        "base URL が指定されていません",
        "--base-url オプションで指定してください",
      )
    }

    logger.info(`Analyzing with ${this.name} (${request.frames.totalFrames} frames)`)

    const OpenAI = (await import("openai")).default
    const timeout = this.name === "ollama" ? 600000 : 120000 // Ollama: 10min, Cloud: 2min
    const client = new OpenAI({ apiKey, baseURL, timeout })

    // タイムスタンプ付きプロンプト構築
    const messageContent = buildFrameAnalysisMessages(
      request.video,
      request.frames,
      request.transcript,
      request.prompt,
    ) as Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }>

    const model = request.options.model && !Object.keys(PRESETS).includes(request.options.model)
      ? request.options.model
      : this.preset.defaultModel

    let response
    try {
      response = await client.chat.completions.create({
        model,
        max_tokens: 16384,
        messages: [
          {
            role: "user" as const,
            content: messageContent,
          },
        ],
      })
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error)
      throw new AnalysisError(
        `${this.name} API 呼び出しに失敗: ${msg}`,
        `API key と接続を確認してください → export ${this.preset.envKey}=your_key`,
      )
    }

    const text = response.choices[0]?.message?.content ?? ""
    const lines = text.split("\n")
    const summary = lines.slice(0, 3).join("\n")

    return {
      summary,
      details: text,
      transcript: request.transcript?.fullText,
      metadata: request.video.metadata,
      model,
      tokenUsage: {
        inputTokens: response.usage?.prompt_tokens,
        outputTokens: response.usage?.completion_tokens,
        totalTokens: response.usage?.total_tokens,
      },
    }
  }
}

export function getAvailablePresets(): string[] {
  return Object.keys(PRESETS)
}

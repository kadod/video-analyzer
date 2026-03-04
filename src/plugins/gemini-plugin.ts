import { AnalysisError } from "../types/index.js"
import type { AnalysisResult, Capability, ModelPlugin, PluginRequest } from "../types/index.js"
import { logger } from "../utils/logger.js"

export class GeminiPlugin implements ModelPlugin {
  readonly name = "gemini"
  readonly capabilities: Capability[] = ["native_video"]
  readonly needsTranscript = false

  isAvailable(): boolean {
    return !!process.env["GEMINI_API_KEY"]
  }

  async analyze(request: PluginRequest): Promise<AnalysisResult> {
    const apiKey = process.env["GEMINI_API_KEY"]
    if (!apiKey) {
      throw new AnalysisError(
        "GEMINI_API_KEY が設定されていません",
        "export GEMINI_API_KEY=your_key を実行してください",
      )
    }

    logger.info("Analyzing with Gemini (native video upload)")

    const { GoogleGenAI } = await import("@google/genai")
    const genai = new GoogleGenAI({ apiKey })

    // Upload video file
    const uploadResult = await genai.files.upload({
      file: request.video.path,
      config: { mimeType: "video/mp4" },
    })

    if (!uploadResult.name) {
      throw new AnalysisError(
        "動画のアップロードに失敗しました",
        "Gemini File API の利用制限を確認してください",
      )
    }

    // Wait for processing
    let file = await genai.files.get({ name: uploadResult.name })
    while (file.state === "PROCESSING") {
      await new Promise((resolve) => setTimeout(resolve, 2000))
      file = await genai.files.get({ name: uploadResult.name })
    }

    if (file.state === "FAILED") {
      throw new AnalysisError(
        "Gemini による動画処理が失敗しました",
        "動画の形式やサイズを確認してください",
      )
    }

    const model = request.options.model?.startsWith("gemini-")
      ? request.options.model
      : "gemini-2.0-flash"

    let response
    try {
      response = await genai.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [
              { fileData: { fileUri: file.uri!, mimeType: file.mimeType! } },
              { text: request.prompt },
            ],
          },
        ],
      })
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error)
      throw new AnalysisError(
        `Gemini API 呼び出しに失敗: ${msg}`,
        "API key と接続を確認してください → export GEMINI_API_KEY=your_key",
      )
    }

    const text = response.text ?? ""
    const lines = text.split("\n")
    const summary = lines.slice(0, 3).join("\n")

    return {
      summary,
      details: text,
      metadata: request.video.metadata,
      model,
      tokenUsage: {
        inputTokens: response.usageMetadata?.promptTokenCount,
        outputTokens: response.usageMetadata?.candidatesTokenCount,
        totalTokens: response.usageMetadata?.totalTokenCount,
      },
    }
  }
}

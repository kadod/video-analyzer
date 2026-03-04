import { AnalysisError } from "../types/index.js"
import type { AnalysisResult, Capability, ModelPlugin, PluginRequest } from "../types/index.js"
import { logger } from "../utils/logger.js"
import { buildClaudeMessages } from "./prompt-builder.js"

export class ClaudePlugin implements ModelPlugin {
  readonly name = "claude"
  readonly capabilities: Capability[] = ["frame_analysis"]
  readonly needsTranscript = true

  isAvailable(): boolean {
    return !!process.env["ANTHROPIC_API_KEY"]
  }

  async analyze(request: PluginRequest): Promise<AnalysisResult> {
    const apiKey = process.env["ANTHROPIC_API_KEY"]
    if (!apiKey) {
      throw new AnalysisError(
        "ANTHROPIC_API_KEY が設定されていません",
        "export ANTHROPIC_API_KEY=your_key を実行してください",
      )
    }

    if (!request.frames || request.frames.frames.length === 0) {
      throw new AnalysisError(
        "フレームが抽出されていません",
        "ffmpeg がインストールされているか確認してください → brew install ffmpeg",
      )
    }

    logger.info(`Analyzing with Claude (${request.frames.totalFrames} frames)`)

    const Anthropic = (await import("@anthropic-ai/sdk")).default
    const client = new Anthropic({ apiKey })

    // タイムスタンプ付きプロンプト構築
    const messageContent = buildClaudeMessages(
      request.video,
      request.frames,
      request.transcript,
      request.prompt,
    )

    const model = request.options.model?.startsWith("claude-")
      ? request.options.model
      : "claude-sonnet-4-20250514"

    let response
    try {
      response = await client.messages.create({
        model,
        max_tokens: 16384,
        messages: [
          {
            role: "user",
            content: messageContent as Parameters<typeof client.messages.create>[0]["messages"][0]["content"],
          },
        ],
      })
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error)
      throw new AnalysisError(
        `Claude API 呼び出しに失敗: ${msg}`,
        "API key と接続を確認してください → export ANTHROPIC_API_KEY=your_key",
      )
    }

    const text = response.content
      .filter((block) => block.type === "text")
      .map((block) => ("text" in block ? block.text : ""))
      .join("\n")

    const lines = text.split("\n")
    const summary = lines.slice(0, 3).join("\n")

    return {
      summary,
      details: text,
      transcript: request.transcript?.fullText,
      metadata: request.video.metadata,
      model,
      tokenUsage: {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        totalTokens: response.usage.input_tokens + response.usage.output_tokens,
      },
    }
  }
}

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { z } from "zod"
import { analyze } from "./core/pipeline.js"
import { download } from "./download/index.js"
import { formatResult } from "./format/index.js"
import { registry } from "./plugins/plugin-registry.js"
import { VideoAnalyzerError } from "./types/index.js"
import { logger } from "./utils/logger.js"

export async function startMcpServer(): Promise<void> {
  const server = new McpServer({
    name: "video-analyzer",
    version: "0.1.0",
  })

  // Tool: analyze_video
  server.tool(
    "analyze_video",
    "動画を分析してAIによる解説を生成",
    {
      source: z.string().describe("動画URL or ファイルパス"),
      prompt: z.string().optional().describe("分析プロンプト"),
      model: z.string().optional().describe("モデル名（gemini/claude/openai等）"),
      format: z.enum(["json", "markdown"]).optional().describe("出力形式"),
      frames: z.number().optional().describe("抽出フレーム数"),
      language: z.string().optional().describe("分析言語"),
      noAudio: z.boolean().optional().describe("音声文字起こしをスキップ"),
    },
    async (params) => {
      try {
        const result = await analyze(params.source, params.prompt, {
          model: params.model,
          format: params.format ?? "json",
          maxFrames: params.frames,
          language: params.language ?? "ja",
          noAudio: params.noAudio ?? false,
        })

        const output = formatResult(result, params.format)

        return {
          content: [{ type: "text" as const, text: output }],
        }
      } catch (error: unknown) {
        const message =
          error instanceof VideoAnalyzerError
            ? `${error.message}\n→ ${error.remediation}`
            : error instanceof Error
              ? error.message
              : String(error)
        return {
          content: [{ type: "text" as const, text: `Error: ${message}` }],
          isError: true,
        }
      }
    },
  )

  // Tool: get_video_info
  server.tool(
    "get_video_info",
    "動画のメタデータを取得（軽量）",
    {
      source: z.string().describe("動画URL or ファイルパス"),
    },
    async (params) => {
      try {
        const video = await download(params.source)
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(video.metadata, null, 2),
            },
          ],
        }
      } catch (error: unknown) {
        const message =
          error instanceof VideoAnalyzerError
            ? `${error.message}\n→ ${error.remediation}`
            : error instanceof Error
              ? error.message
              : String(error)
        return {
          content: [{ type: "text" as const, text: `Error: ${message}` }],
          isError: true,
        }
      }
    },
  )

  // Tool: list_models
  server.tool(
    "list_models",
    "利用可能なAIモデル一覧を表示",
    {},
    async () => {
      const models = registry.listAvailable()
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(models, null, 2),
          },
        ],
      }
    },
  )

  logger.info("Starting MCP Server...")
  const transport = new StdioServerTransport()
  await server.connect(transport)
}

// Direct execution
const isDirectRun = process.argv[1]?.endsWith("mcp.js") || process.argv.includes("--mcp")
if (isDirectRun) {
  startMcpServer().catch((error: unknown) => {
    logger.error(`MCP Server error: ${error instanceof Error ? error.message : String(error)}`)
    process.exit(1)
  })
}

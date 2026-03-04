import { Command } from "commander"
import { analyze } from "./core/pipeline.js"
import { formatResult } from "./format/index.js"
import { registry } from "./plugins/plugin-registry.js"
import { VideoAnalyzerError } from "./types/index.js"
import { logger, setLogLevel } from "./utils/logger.js"
import { writeFile } from "node:fs/promises"

const program = new Command()

program
  .name("video-analyzer")
  .description("AI-powered video analysis CLI & MCP Server")
  .version("0.1.0")
  .argument("[source]", "動画URL or ファイルパス")
  .option("-p, --prompt <text>", "分析プロンプト", "この動画の内容を詳しく説明してください")
  .option("-m, --model <name>", "モデル指定（gemini/claude/openai/qwen/grok/groq/together/mistral/custom）")
  .option("-f, --format <type>", "出力形式（json/markdown）", "json")
  .option("-n, --frames <number>", "抽出フレーム数", parseInt)
  .option("-l, --language <lang>", "分析言語", "ja")
  .option("-o, --output <path>", "出力ファイルパス")
  .option("--no-audio", "音声文字起こしをスキップ")
  .option("--whisper-model <size>", "Whisperモデル（tiny/base/small）", "base")
  .option("--base-url <url>", "カスタムOpenAI互換エンドポイント")
  .option("--api-key <key>", "API key（環境変数推奨）")
  .option("--list-models", "利用可能なモデル一覧を表示")
  .option("--verbose", "詳細ログ")
  .option("--mcp", "MCP Serverモードで起動")
  .action(async (source: string | undefined, opts: Record<string, unknown>) => {
    try {
      if (opts["verbose"]) {
        setLogLevel("debug")
      }

      // MCP mode
      if (opts["mcp"]) {
        const { startMcpServer } = await import("./mcp.js")
        await startMcpServer()
        return
      }

      // List models
      if (opts["listModels"]) {
        const models = registry.listAvailable()
        process.stdout.write("利用可能なモデル:\n")
        for (const m of models) {
          const status = m.available ? "✓" : "✗"
          process.stdout.write(`  ${status} ${m.name} (${m.capabilities.join(", ")})\n`)
        }
        return
      }

      if (!source) {
        program.help()
        return
      }

      // Run analysis
      const result = await analyze(source, opts["prompt"] as string, {
        model: opts["model"] as string | undefined,
        format: (opts["format"] as "json" | "markdown") ?? "json",
        maxFrames: opts["frames"] as number | undefined,
        language: (opts["language"] as string) ?? "ja",
        noAudio: opts["audio"] === false,
        whisperModel: (opts["whisperModel"] as "tiny" | "base" | "small") ?? "base",
        baseUrl: opts["baseUrl"] as string | undefined,
        apiKey: opts["apiKey"] as string | undefined,
        verbose: !!opts["verbose"],
      })

      const output = formatResult(result, opts["format"] as string)

      if (opts["output"]) {
        await writeFile(opts["output"] as string, output, "utf-8")
        logger.info(`Output written to: ${opts["output"]}`)
      } else {
        process.stdout.write(output + "\n")
      }
    } catch (error: unknown) {
      if (error instanceof VideoAnalyzerError) {
        logger.error(`${error.message}\n  → ${error.remediation}`)
      } else {
        logger.error(error instanceof Error ? error.message : String(error))
      }
      process.exit(1)
    }
  })

program.parse()

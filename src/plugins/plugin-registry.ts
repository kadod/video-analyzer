import { z } from "zod"
import { PluginNotFoundError } from "../types/index.js"
import type { ModelPlugin } from "../types/index.js"
import { GeminiPlugin } from "./gemini-plugin.js"
import { ClaudePlugin } from "./claude-plugin.js"
import { OpenAICompatPlugin, getAvailablePresets } from "./openai-compat-plugin.js"

const ResolveInputSchema = z.string().optional()

class PluginRegistry {
  private plugins: ModelPlugin[] = []

  constructor() {
    // Register built-in plugins
    this.plugins.push(new GeminiPlugin())
    this.plugins.push(new ClaudePlugin())

    // Register all OpenAI-compatible presets
    for (const preset of getAvailablePresets()) {
      this.plugins.push(new OpenAICompatPlugin(preset))
    }
  }

  resolve(modelName?: string, baseUrl?: string): ModelPlugin {
    ResolveInputSchema.parse(modelName)

    if (modelName) {
      // Check for custom with base URL
      if (modelName === "custom" && baseUrl) {
        return new OpenAICompatPlugin("custom", baseUrl)
      }

      // Find by name
      const plugin = this.plugins.find((p) => p.name === modelName)
      if (plugin) {
        if (!plugin.isAvailable()) {
          throw new PluginNotFoundError(
            `${modelName} の API key が設定されていません`,
            `環境変数を設定してください → video-analyzer --list-models で確認`,
          )
        }
        return plugin
      }

      throw new PluginNotFoundError(
        `モデル "${modelName}" が見つかりません`,
        `利用可能なモデル: ${this.listAvailable().map((p) => p.name).join(", ")} → video-analyzer --list-models`,
      )
    }

    // Auto-select: prefer native_video capability
    const nativePlugin = this.plugins.find(
      (p) => p.isAvailable() && p.capabilities.includes("native_video"),
    )
    if (nativePlugin) return nativePlugin

    // Fallback: any available plugin
    const anyPlugin = this.plugins.find((p) => p.isAvailable())
    if (anyPlugin) return anyPlugin

    throw new PluginNotFoundError(
      "利用可能なモデルが見つかりません",
      "いずれかの API key を設定してください → video-analyzer --list-models で確認",
    )
  }

  listAvailable(): { name: string; available: boolean; capabilities: string[] }[] {
    return this.plugins.map((p) => ({
      name: p.name,
      available: p.isAvailable(),
      capabilities: [...p.capabilities],
    }))
  }
}

export const registry = new PluginRegistry()

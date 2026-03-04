import type { ExtractedFrames, Transcript, VideoFile } from "../types/index.js"

function formatTimestamp(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = Math.floor(seconds % 60)
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
  return `${m}:${String(s).padStart(2, "0")}`
}

/**
 * タイムスタンプ付きフレーム列 + コンテキスト付きプロンプトを構築。
 * AIが各フレームの時間位置を把握し、時系列で分析できるようにする。
 */
export function buildFrameAnalysisMessages(
  video: VideoFile,
  frames: ExtractedFrames,
  transcript: Transcript | undefined,
  userPrompt: string,
): { type: string; text?: string; image_url?: { url: string } }[] {
  const content: { type: string; text?: string; image_url?: { url: string } }[] = []

  // システムコンテキスト
  const meta = [
    `動画情報: "${video.metadata.title}"`,
    `長さ: ${formatTimestamp(video.metadata.duration)}`,
    `解像度: ${video.metadata.resolution ?? "不明"}`,
    `抽出フレーム数: ${frames.totalFrames}枚`,
    `各フレームにはタイムスタンプ（動画内の時刻）が記載されています。`,
    ``,
    `指示: 以下のフレーム群を時系列順に分析し、動画の内容を詳細に記述してください。`,
    `画面の変化、テキスト内容、操作手順、表示されている情報を漏れなく読み取ってください。`,
  ]

  if (transcript) {
    meta.push(``, `=== 音声文字起こし ===`, transcript.fullText, `=== 文字起こし終了 ===`)
  }

  meta.push(``, `ユーザーの質問/指示: ${userPrompt}`)

  content.push({ type: "text", text: meta.join("\n") })

  // フレームをタイムスタンプ付きで挿入
  // 連続画像にタイムスタンプテキストを挟むことでAIが時系列を把握できる
  for (const frame of frames.frames) {
    content.push({
      type: "text",
      text: `--- [${formatTimestamp(frame.timestamp)}] ---`,
    })
    content.push({
      type: "image_url",
      image_url: { url: `data:image/jpeg;base64,${frame.base64}` },
    })
  }

  return content
}

/**
 * Claude用のメッセージを構築（image type形式）。
 */
export function buildClaudeMessages(
  video: VideoFile,
  frames: ExtractedFrames,
  transcript: Transcript | undefined,
  userPrompt: string,
): { type: string; text?: string; source?: { type: string; media_type: string; data: string } }[] {
  const content: { type: string; text?: string; source?: { type: string; media_type: string; data: string } }[] = []

  const meta = [
    `動画情報: "${video.metadata.title}"`,
    `長さ: ${formatTimestamp(video.metadata.duration)}`,
    `解像度: ${video.metadata.resolution ?? "不明"}`,
    `抽出フレーム数: ${frames.totalFrames}枚`,
    `各フレームにはタイムスタンプ（動画内の時刻）が記載されています。`,
    ``,
    `指示: 以下のフレーム群を時系列順に分析し、動画の内容を詳細に記述してください。`,
    `画面の変化、テキスト内容、操作手順、表示されている情報を漏れなく読み取ってください。`,
  ]

  if (transcript) {
    meta.push(``, `=== 音声文字起こし ===`, transcript.fullText, `=== 文字起こし終了 ===`)
  }

  meta.push(``, `ユーザーの質問/指示: ${userPrompt}`)

  content.push({ type: "text", text: meta.join("\n") })

  for (const frame of frames.frames) {
    content.push({
      type: "text",
      text: `--- [${formatTimestamp(frame.timestamp)}] ---`,
    })
    content.push({
      type: "image",
      source: {
        type: "base64",
        media_type: "image/jpeg",
        data: frame.base64,
      },
    })
  }

  return content
}

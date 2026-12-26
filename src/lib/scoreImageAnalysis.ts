import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { SCORING_MODES, type ScoringModeId } from './scoringModes'

export interface ScoreImageAnalysis {
  /** 読み取れなかった・対象外のときは null */
  scoringMode: ScoringModeId | null
  /** 補正対象外のモード（精密採点NIGHT など）と判定された */
  isSpecialMode: boolean
  songTitle: string | null
  rawScore: number | null
}

const FUNCTION_NAME = 'analyze-score-image'
// Claude は長辺 1568px を超える画像を内部で縮小するので、それ以上送っても精度は上がらず転送が遅くなるだけ
const MAX_IMAGE_EDGE_PX = 1568
const JPEG_QUALITY = 0.85
const MAX_SONG_TITLE_LENGTH = 100
const MAX_SERVER_MESSAGE_LENGTH = 200
const NETWORK_ERROR_MESSAGE = '写真の読み取りに失敗しました。通信状況を確認して再試行してください'
const SCORE_DECIMALS = 3

const SCORING_MODE_IDS = new Set<string>(SCORING_MODES.map((mode) => mode.id))

function isValidScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
}

/** Edge Function の応答は外部入力なので、型と範囲を検証してから使う */
export function parseAnalysisResponse(body: unknown): ScoreImageAnalysis {
  if (typeof body !== 'object' || body === null) {
    throw new Error('読み取り結果の形式が正しくありません')
  }
  const { scoringMode, songTitle, rawScore } = body as Record<string, unknown>
  const title = typeof songTitle === 'string' ? songTitle.trim().slice(0, MAX_SONG_TITLE_LENGTH) : ''
  return {
    scoringMode: typeof scoringMode === 'string' && SCORING_MODE_IDS.has(scoringMode)
      ? (scoringMode as ScoringModeId)
      : null,
    isSpecialMode: scoringMode === 'unsupported',
    songTitle: title || null,
    rawScore: isValidScore(rawScore) ? Number(rawScore.toFixed(SCORE_DECIMALS)) : null,
  }
}

/**
 * Edge Function がエラー応答で返した文言（上限到達など、画面向けに書いたもの）を取り出す。
 * 応答が読めない・形が違うときや通信自体の失敗では、通信状況を確認してもらう文言にする
 */
export async function invokeErrorMessage(error: unknown): Promise<string> {
  if (!(error instanceof FunctionsHttpError) || !(error.context instanceof Response)) return NETWORK_ERROR_MESSAGE
  try {
    const body: unknown = await error.context.json()
    const message = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).error : undefined
    return typeof message === 'string' && message.length > 0 ? message.slice(0, MAX_SERVER_MESSAGE_LENGTH) : NETWORK_ERROR_MESSAGE
  } catch {
    // 本文が JSON でない（ゲートウェイのエラーページなど）。呼び出し元で error 自体をログに出している
    return NETWORK_ERROR_MESSAGE
  }
}

/** スマホの写真は数MBあるので、送る前に縮小して JPEG の base64 にする */
async function encodeImage(image: File): Promise<{ imageBase64: string; mediaType: string }> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(image)
  } catch (cause) {
    throw new Error('この画像は読み込めませんでした（JPEG / PNG の写真を選んでください）', { cause })
  }
  const scale = Math.min(1, MAX_IMAGE_EDGE_PX / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY)
  return { imageBase64: dataUrl.slice(dataUrl.indexOf(',') + 1), mediaType: 'image/jpeg' }
}

/**
 * 採点画面の写真から採点モード・曲名・点数を読み取る。
 * 画像は Edge Function 経由で Claude に送るだけで、どこにも保存しない。
 */
export async function analyzeScoreImage(image: File): Promise<ScoreImageAnalysis> {
  const payload = await encodeImage(image)
  const { data, error } = await supabase.functions.invoke(FUNCTION_NAME, { body: payload })
  if (error) {
    console.error('[scoreImageAnalysis] invoke failed', error)
    throw new Error(await invokeErrorMessage(error), { cause: error })
  }
  return parseAnalysisResponse(data)
}

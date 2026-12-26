import { SCORING_MODES, getScoringMode, type Brand, type ScoringModeId } from './scoringModes'

/**
 * isSpecialMode が true（補正対象外モード）のとき、brand / scoringMode / candidateModels は
 * 型を満たすためのダミー値で意味を持たない。呼び出し側は isSpecialMode を先に見ること。
 */
export interface DetectionResult {
  brand: Brand
  scoringMode: ScoringModeId
  candidateModels: string[]
  isSpecialMode: boolean
}

const FAKE_DETECTION_DELAY_MS = 1000
const SPECIAL_FILENAME_MARKER = 'special'

/**
 * 採点画面の写真から採点モードを判定する擬似実装。
 *
 * TODO(mvp): 後でこの1関数を Edge Function + 画像解析に差し替える。シグネチャは維持すること。
 * 現状は画像をどこにもアップロードせず、ファイル名・サイズから決定的に結果を返すだけ。
 */
export async function detectScoringMode(image: File): Promise<DetectionResult> {
  await new Promise<void>((resolve) => setTimeout(resolve, FAKE_DETECTION_DELAY_MS))

  if (image.name.toLowerCase().includes(SPECIAL_FILENAME_MARKER)) {
    const placeholder = SCORING_MODES[0]
    return {
      brand: placeholder.brand,
      scoringMode: placeholder.id,
      candidateModels: [],
      isSpecialMode: true,
    }
  }

  const seed = [...image.name].reduce((sum, char) => sum + char.charCodeAt(0), image.size)
  const mode = getScoringMode(SCORING_MODES[seed % SCORING_MODES.length].id)
  return {
    brand: mode.brand,
    scoringMode: mode.id,
    candidateModels: [...mode.candidateModels],
    isSpecialMode: false,
  }
}

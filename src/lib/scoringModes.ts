export type Brand = 'dam' | 'joysound'

export type ScoringModeId =
  | 'dam_ai_heart'
  | 'dam_ai'
  | 'dam_dx_g'
  | 'dam_dx'
  | 'joysound_ai_plus'
  | 'joysound_ai'
  | 'joysound_master'
  | 'joysound_grand_prix'

export interface ScoringMode {
  /** DB の scoring_mode カラムにそのまま保存する値 */
  id: ScoringModeId
  brand: Brand
  label: string
  /** 写真からは機種を確定できないため、候補までしか持たない */
  candidateModels: string[]
}

// 全国採点グランプリは採点方式が分析採点と同じでも記録条件が違うため、補正を混ぜないよう独立させている
export const SCORING_MODES: readonly ScoringMode[] = [
  { id: 'dam_ai_heart', brand: 'dam', label: '精密採点Ai Heart', candidateModels: ['LIVE DAM WAO!'] },
  { id: 'dam_ai', brand: 'dam', label: '精密採点Ai', candidateModels: ['LIVE DAM AiR', 'LIVE DAM Ai'] },
  {
    id: 'dam_dx_g',
    brand: 'dam',
    label: '精密採点DX-G',
    candidateModels: ['LIVE DAM AiR', 'LIVE DAM Ai', 'LIVE DAM STADIUM STAGE', 'LIVE DAM STADIUM'],
  },
  { id: 'dam_dx', brand: 'dam', label: '精密採点DX', candidateModels: ['LIVE DAM'] },
  { id: 'joysound_ai_plus', brand: 'joysound', label: '分析採点AI+', candidateModels: ['X1 GOLD', 'X1', 'X1 RED'] },
  { id: 'joysound_ai', brand: 'joysound', label: '分析採点AI', candidateModels: ['MAX GO'] },
  {
    id: 'joysound_master',
    brand: 'joysound',
    label: '分析採点マスター',
    candidateModels: ['X1 GOLD', 'X1', 'MAX GO', 'MAX2', 'MAX', '響II', '響'],
  },
  {
    id: 'joysound_grand_prix',
    brand: 'joysound',
    label: '全国採点グランプリ',
    candidateModels: ['X1 GOLD', 'X1', 'MAX GO'],
  },
]

export function getScoringMode(id: ScoringModeId): ScoringMode {
  const mode = SCORING_MODES.find((candidate) => candidate.id === id)
  if (!mode) throw new Error(`Unknown scoring mode id: ${id}`)
  return mode
}

export function getModesByBrand(brand: Brand): ScoringMode[] {
  return SCORING_MODES.filter((mode) => mode.brand === brand)
}

import { describe, expect, it } from 'vitest'
import { SCORING_MODES, getModesByBrand, getScoringMode } from './scoringModes'

describe('scoringModes', () => {
  it('has 8 modes with unique ids', () => {
    expect(SCORING_MODES).toHaveLength(8)
    expect(new Set(SCORING_MODES.map((mode) => mode.id)).size).toBe(8)
  })

  it.each([
    ['dam_ai_heart', ['LIVE DAM WAO!']],
    ['dam_ai', ['LIVE DAM AiR', 'LIVE DAM Ai']],
    ['dam_dx_g', ['LIVE DAM AiR', 'LIVE DAM Ai', 'LIVE DAM STADIUM STAGE', 'LIVE DAM STADIUM']],
    ['dam_dx', ['LIVE DAM']],
    ['joysound_ai_plus', ['X1 GOLD', 'X1', 'X1 RED']],
    ['joysound_ai', ['MAX GO']],
    ['joysound_master', ['X1 GOLD', 'X1', 'MAX GO', 'MAX2', 'MAX', '響II', '響']],
    ['joysound_grand_prix', ['X1 GOLD', 'X1', 'MAX GO']],
  ] as const)('%s has the expected candidate models', (id, models) => {
    expect(getScoringMode(id).candidateModels).toEqual(models)
  })

  it('getModesByBrand returns 4 dam modes only', () => {
    const modes = getModesByBrand('dam')
    expect(modes).toHaveLength(4)
    expect(modes.every((mode) => mode.brand === 'dam')).toBe(true)
  })

  it('getModesByBrand returns 4 joysound modes only', () => {
    const modes = getModesByBrand('joysound')
    expect(modes).toHaveLength(4)
    expect(modes.every((mode) => mode.brand === 'joysound')).toBe(true)
  })
})

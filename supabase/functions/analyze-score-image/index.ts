// カラオケ採点画面の写真から「採点モード・曲名・点数」を読み取る Edge Function。
// ANTHROPIC_API_KEY は Supabase の secrets に置く（フロントには絶対に出さない）。
// verify_jwt は既定の true のまま使う＝ログインユーザー以外は呼べず、API キーを悪用されない。
import Anthropic from 'npm:@anthropic-ai/sdk@1.25.0'
import { createClient } from 'npm:@supabase/supabase-js@2.121.0'

// 文字を読むだけのタスクなので Haiku で十分（Opus 5.5 の約 1/40 の単価、実測で約0.07円/回）
const MODEL = 'claude-haiku-5-5'
// Claude の画像入力上限は 5MB。base64 は約 4/3 倍になるので文字数で上限を見る
const MAX_BASE64_LENGTH = Math.floor((5 * 1024 * 1024 * 4) / 3)
const ALLOWED_MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const
type MediaType = (typeof ALLOWED_MEDIA_TYPES)[number]

// src/lib/scoringModes.ts の ID と一致させること（Deno からは src を import できないため複製）
const SCORING_MODE_IDS = [
  'dam_ai_heart',
  'dam_ai',
  'dam_dx_g',
  'dam_dx',
  'joysound_ai_plus',
  'joysound_ai',
  'joysound_master',
  'joysound_grand_prix',
] as const

const SYSTEM_PROMPT = `あなたは日本のカラオケ採点画面の写真を読み取る係です。
写真から次の3つを読み取り、指定の JSON だけを返してください。

1. scoringMode: 画面に表示されている採点モード
   - dam_ai_heart: DAM「精密採点Ai Heart」
   - dam_ai: DAM「精密採点Ai」
   - dam_dx_g: DAM「精密採点DX-G」
   - dam_dx: DAM「精密採点DX」（DX-G ではないもの）
     ※ 画面にモード名が出ないことが多い。dam_ai_heart と dam_ai は次で見分ける
       - dam_ai_heart: 「ハートボーナス」の表示、ハート型の「ハートタイプ」がある。レーダーは「聴感」を含む6角形
       - dam_ai: 「Ai感性ボーナス」の表示、「Ai感性」のゲージがある。ハートはない。レーダーは5角形
   - joysound_ai_plus: JOYSOUND「分析採点AI+」
   - joysound_ai: JOYSOUND「分析採点AI」（AI+ ではないもの）
   - joysound_master: JOYSOUND「分析採点マスター」
   - joysound_grand_prix: JOYSOUND「全国採点グランプリ」
   - unsupported: 上記以外の採点（精密採点NIGHT・コラボ・DXデュエット・DXミリオン、シンプル採点、激辛、分析採点Ⅲ など）
   - unknown: 採点画面ではない、またはモードを判断できない
2. songTitle: 曲名。画面に表示されている表記のまま。読めなければ null
3. rawScore: 総合点数（0〜100、小数点以下は表示どおり最大3桁）。項目別の点数ではなく総合点。読めなければ null

推測で埋めないこと。確信が持てない項目は unknown / null にしてください。`

const OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    scoringMode: { type: 'string', enum: [...SCORING_MODE_IDS, 'unsupported', 'unknown'] },
    songTitle: { type: ['string', 'null'] },
    rawScore: { type: ['number', 'null'] },
  },
  required: ['scoringMode', 'songTitle', 'rawScore'],
  additionalProperties: false,
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

function parseRequest(body: unknown): { imageBase64: string; mediaType: MediaType } | string {
  if (typeof body !== 'object' || body === null) return 'リクエストの形式が正しくありません'
  const { imageBase64, mediaType } = body as Record<string, unknown>
  if (typeof imageBase64 !== 'string' || imageBase64.length === 0) return '画像がありません'
  if (imageBase64.length > MAX_BASE64_LENGTH) return '画像が大きすぎます（5MB まで）'
  if (!ALLOWED_MEDIA_TYPES.includes(mediaType as MediaType)) return '対応していない画像形式です'
  return { imageBase64, mediaType: mediaType as MediaType }
}

const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') })

async function analyze(imageBase64: string, mediaType: MediaType): Promise<unknown> {
  // Haiku 5.5 は server-side fallback 非対応なので、拒否されたら下の refusal 判定でエラーにする
  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 2048,
    // 画面の文字を読むだけなので深い推論は不要。速さを優先する
    output_config: { effort: 'low', format: { type: 'json_schema', schema: OUTPUT_SCHEMA } },
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mediaType, data: imageBase64 } },
          { type: 'text', text: 'この採点画面を読み取ってください。' },
        ],
      },
    ],
  })
  if (response.stop_reason === 'refusal') throw new Error(`refusal: ${response.stop_details?.category}`)
  if (response.stop_reason === 'max_tokens') throw new Error('output truncated by max_tokens')
  const text = response.content.find((block) => block.type === 'text')
  if (!text || text.type !== 'text') throw new Error('no text block in response')
  return JSON.parse(text.text)
}

const QUOTA_EXCEEDED_MESSAGE = '今日の写真読み取りの上限（50回）に達しました。曲名と点数は手で入力してください'

/**
 * 呼び出したユーザーの1日の読み取り回数を1つ消費する（上限は migration の consume_image_analysis_quota）。
 * ユーザーの JWT のまま RPC を呼ぶので、関数内の auth.uid() が本人になる
 */
async function consumeDailyQuota(authorization: string): Promise<boolean> {
  const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: authorization } },
  })
  const { data, error } = await supabase.rpc('consume_image_analysis_quota')
  if (error) throw new Error(`quota check failed: ${error.message}`)
  return data === true
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (req.method !== 'POST') return json({ error: 'POST のみ対応しています' }, 405)

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return json({ error: 'リクエストの形式が正しくありません' }, 400)
  }
  const parsed = parseRequest(body)
  if (typeof parsed === 'string') return json({ error: parsed }, 400)

  try {
    // 回数の確認に失敗したら読み取りもしない（確認なしで Claude を呼べる状態を作らないため）
    if (!(await consumeDailyQuota(req.headers.get('Authorization') ?? ''))) {
      return json({ error: QUOTA_EXCEEDED_MESSAGE }, 429)
    }
  } catch (error) {
    console.error('[analyze-score-image] quota check failed', error)
    return json({ error: '写真の読み取りに失敗しました' }, 502)
  }

  try {
    return json(await analyze(parsed.imageBase64, parsed.mediaType))
  } catch (error) {
    // 詳細はログ（開発者向け）にだけ出し、画面には固定文言を返す
    console.error('[analyze-score-image] analysis failed', error)
    if (error instanceof Anthropic.RateLimitError) {
      return json({ error: '混み合っています。少し待ってから再試行してください' }, 429)
    }
    return json({ error: '写真の読み取りに失敗しました' }, 502)
  }
})

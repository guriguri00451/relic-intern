// 宣伝動画用の素材撮影。Supabase / Claude には一切繋がず、同一オリジンの /auth /rest /functions を
// Playwright でモックする。.env.local は読まない（vite には実行時 env でダミー値を渡して上書きする）。
import { spawn } from 'node:child_process'
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const PHOTO_DIR = path.join(ROOT, 'assets/promo/photos')
const OUT_DIR = path.join(ROOT, 'assets/promo/out')
const PORT = 5199
const ORIGIN = `http://localhost:${PORT}`
// 縦動画(1080x1920)。モバイルレイアウトになる 540x960 CSS px を 2x で撮る
const VIEWPORT = { width: 540, height: 960 }
const PAUSE_MS = 900

// 写真は私が目視で読んだ値。実際の Claude 読み取りではなくモックの返答なので、動画では「判定結果」の見せ方の確認用
const PHOTOS = {
  first: { file: '11.jpg', scoringMode: 'dam_ai', songTitle: '天体観測', rawScore: 89.01 },
  rest: [
    { file: '7.jpg', scoringMode: 'dam_ai', songTitle: 'レディメイド', rawScore: 85.941 },
    { file: '8.jpg', scoringMode: 'dam_ai', songTitle: '怪獣', rawScore: 87.151 },
    { file: '9.jpg', scoringMode: 'dam_ai', songTitle: '新宝島', rawScore: 86.278 },
    { file: '10.jpg', scoringMode: 'dam_ai', songTitle: '夜の踊り子', rawScore: 91.942 },
    { file: '12.jpg', scoringMode: 'dam_ai', songTitle: '赤黄色の金木犀', rawScore: 89.461 },
  ],
}

const USER_ID = '00000000-0000-4000-8000-000000000001'
const DAY_MS = 24 * 60 * 60 * 1000
const SONG_ORDER = ['天体観測', 'レディメイド', '怪獣', '新宝島', '夜の踊り子', '赤黄色の金木犀']
// DAM の過去来店はダミー（モード違いの同曲記録を作り、補正を効かせるため）
const PAST_SESSIONS = [
  { daysAgo: 21, mode: 'dam_ai', brand: 'dam', model: 'LIVE DAM Ai', scores: [87.9, 86.9, 88.6, 87.6, 90.3, 91.2] },
  { daysAgo: 14, mode: 'dam_dx_g', brand: 'dam', model: 'LIVE DAM STADIUM', scores: [90.4, 88.4, 90.2, 89.1, 92.5, 92.0] },
]
// JOYSOUND の過去来店は本人の写真（photos/18-26.jpg）から読んだ実データ。時刻は画面表示（2026/6/7）に合わせる。
// 21.jpg と 22.jpg は同じ「シャルル」画面の撮り直しなので1曲として数える。
// 27.jpg は曲名がバナーで隠れて読めないため入れていない
const REAL_JOYSOUND_SESSIONS = [
  {
    startedAt: '2026-06-07T19:35:00+09:00', mode: 'joysound_master', brand: 'joysound',
    scores: [
      { songTitle: 'Lemon', rawScore: 88.207, sungAt: '2026-06-07T19:41:00+09:00' },
      { songTitle: '3月9日', rawScore: 90.95, sungAt: '2026-06-07T19:47:00+09:00' },
      { songTitle: 'リライト', rawScore: 86.566, sungAt: '2026-06-07T20:26:00+09:00' },
      { songTitle: 'シャルル', rawScore: 89.373, sungAt: '2026-06-07T21:28:00+09:00' },
      { songTitle: '夜の踊り子', rawScore: 87.055, sungAt: '2026-06-07T21:33:00+09:00' },
      { songTitle: 'ドライフラワー', rawScore: 86.943, sungAt: '2026-06-07T21:40:00+09:00' },
      { songTitle: 'キングゲイナー・オーバー!', rawScore: 82.171, sungAt: '2026-06-07T21:55:00+09:00' },
      { songTitle: 'キミに100パーセント', rawScore: 89.102, sungAt: '2026-06-07T21:58:00+09:00' },
    ],
  },
]
// 別ブランドの写真も判定できる場面用（来店は開始しない）
const JOYSOUND_DETECTION = { file: '18.jpg', scoringMode: 'joysound_master', songTitle: 'Lemon', rawScore: 88.207 }

function fakeJwt() {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const exp = Math.floor(Date.now() / 1000) + 3600
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: USER_ID, exp, role: 'authenticated' })}.sig`
}

function buildStore() {
  const sessions = []
  const scores = []
  for (const past of PAST_SESSIONS) {
    const id = crypto.randomUUID()
    const startedAt = Date.now() - past.daysAgo * DAY_MS
    sessions.push({
      id, user_id: USER_ID, brand: past.brand, scoring_mode: past.mode, machine_model: past.model,
      store_name: null, started_at: new Date(startedAt).toISOString(), ended_at: new Date(startedAt + 2 * 3600e3).toISOString(),
    })
    past.scores.forEach((rawScore, index) => {
      scores.push({
        id: crypto.randomUUID(), user_id: USER_ID, session_id: id, song_title: SONG_ORDER[index],
        raw_score: rawScore, sung_at: new Date(startedAt + index * 6 * 60e3).toISOString(),
      })
    })
  }
  for (const real of REAL_JOYSOUND_SESSIONS) {
    const id = crypto.randomUUID()
    sessions.push({
      id, user_id: USER_ID, brand: real.brand, scoring_mode: real.mode, machine_model: null,
      store_name: null, started_at: new Date(real.startedAt).toISOString(), ended_at: new Date(Date.parse(real.startedAt) + 2 * 3600e3).toISOString(),
    })
    for (const score of real.scores) {
      scores.push({
        id: crypto.randomUUID(), user_id: USER_ID, session_id: id, song_title: score.songTitle,
        raw_score: score.rawScore, sung_at: new Date(score.sungAt).toISOString(),
      })
    }
  }
  return { sessions, scores }
}

function matchesFilters(row, searchParams) {
  for (const [key, value] of searchParams) {
    if (value.startsWith('eq.') && key in row && String(row[key]) !== value.slice(3)) return false
  }
  return true
}

async function installMocks(context, analysisRef) {
  const store = buildStore()
  const authToken = {
    access_token: fakeJwt(), token_type: 'bearer', expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'dummy-refresh',
    user: { id: USER_ID, aud: 'authenticated', role: 'authenticated', email: 'demo@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
  }
  // supabase-js の保存キーは URL のホスト名の先頭ラベル（localhost）から決まる
  await context.addInitScript((token) => {
    localStorage.setItem('sb-localhost-auth-token', JSON.stringify(token))
  }, authToken)

  const reply = (route, body, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

  await context.route('**/auth/v1/**', (route) => reply(route, authToken.user))

  await context.route('**/rest/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const table = url.pathname.split('/').pop()
    const rows = table === 'sessions' ? store.sessions : store.scores
    const wantsObject = (request.headers()['accept'] ?? '').includes('vnd.pgrst.object')
    const respond = (matched, status = 200) =>
      reply(route, wantsObject ? (matched[0] ?? null) : matched, status)

    if (request.method() === 'GET') {
      return respond(rows.filter((row) => matchesFilters(row, url.searchParams)))
    }
    if (request.method() === 'POST') {
      const input = request.postDataJSON()
      const created = table === 'sessions'
        ? { id: crypto.randomUUID(), user_id: USER_ID, machine_model: null, store_name: null, started_at: new Date().toISOString(), ended_at: null, ...input }
        : { id: crypto.randomUUID(), user_id: USER_ID, sung_at: new Date().toISOString(), ...input }
      rows.push(created)
      return respond([created], 201)
    }
    if (request.method() === 'PATCH') {
      const patch = request.postDataJSON()
      const matched = rows.filter((row) => matchesFilters(row, url.searchParams) && (!url.searchParams.has('ended_at') || row.ended_at === null))
      matched.forEach((row) => Object.assign(row, patch))
      return respond(matched)
    }
    return reply(route, [])
  })

  await context.route('**/functions/v1/analyze-score-image', async (route) => {
    // 実際の判定待ち（数秒）に近づけて「判定中…」を画面に出す
    await new Promise((resolve) => setTimeout(resolve, 1800))
    const { file, ...analysis } = analysisRef.current
    return reply(route, analysis)
  })
}

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      if ((await fetch(ORIGIN)).ok) return
    } catch { /* 起動待ち */ }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`vite dev サーバーが ${ORIGIN} で起動しませんでした`)
}

async function main() {
  rmSync(OUT_DIR, { recursive: true, force: true })
  mkdirSync(path.join(OUT_DIR, 'video-raw'), { recursive: true })

  const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--host', 'localhost', '--bypass-lock'], {
    cwd: ROOT,
    env: { ...process.env, VITE_SUPABASE_URL: ORIGIN, VITE_SUPABASE_ANON_KEY: 'dummy-anon-key' },
    stdio: 'ignore',
  })
  try {
    await waitForServer()
    const browser = await chromium.launch()
    const context = await browser.newContext({
      viewport: VIEWPORT, deviceScaleFactor: 2, locale: 'ja-JP', timezoneId: 'Asia/Tokyo',
      recordVideo: { dir: path.join(OUT_DIR, 'video-raw'), size: { width: 1080, height: 1920 } },
    })
    const analysisRef = { current: PHOTOS.first }
    await installMocks(context, analysisRef)
    const page = await context.newPage()
    page.on('dialog', (dialog) => void dialog.accept())
    // fullPage 撮影だと画面下固定のナビが途中に写り込むので、その間だけ固定を解く
    const shot = async (name, options = {}) => {
      const target = path.join(OUT_DIR, `${name}.png`)
      if (!options.fullPage) return page.screenshot({ path: target, ...options })
      const style = await page.addStyleTag({ content: '[class*="fixed"] { position: static !important; }' })
      await page.screenshot({ path: target, ...options })
      await style.evaluate((node) => node.remove())
    }
    const pause = (ms = PAUSE_MS) => page.waitForTimeout(ms)

    await page.goto(ORIGIN)
    await page.getByText('実質スコアの推移').waitFor()
    await pause()
    await shot('01-dashboard')

    await page.getByRole('link', { name: '来店を始める' }).click()
    await page.getByText('採点画面を撮影').waitFor()
    await pause()
    await shot('02-new-empty')

    // 実機ではカメラ起動 → 撮影。ここでは同じ file input に写真を渡して再現する
    await page.locator('#score-image').setInputFiles(path.join(PHOTO_DIR, PHOTOS.first.file))
    await page.getByRole('status').filter({ hasText: '判定中' }).waitFor()
    await shot('03-detecting', { fullPage: true })
    await page.locator('#scoring-mode').waitFor()
    await pause()
    await page.getByText('判定結果').scrollIntoViewIfNeeded()
    await pause(1500)
    await shot('04-detected')
    await shot('04-detected-full', { fullPage: true })

    await page.getByRole('button', { name: '来店を開始' }).click()
    await page.getByLabel('曲名').waitFor()
    await pause(1200)
    await shot('05-session-prefilled', { fullPage: true })
    await page.getByRole('button', { name: '追加' }).click()
    await pause()

    for (const photo of PHOTOS.rest) {
      analysisRef.current = photo
      await page.getByLabel('採点画面の写真').setInputFiles(path.join(PHOTO_DIR, photo.file))
      await page.getByRole('status').filter({ hasText: '読み取った内容' }).waitFor()
      await pause(600)
      if (photo === PHOTOS.rest[0]) await shot('06-photo-read', { fullPage: true })
      await page.getByRole('button', { name: '追加' }).click()
      await pause(700)
    }
    await shot('07-session-songs', { fullPage: true })

    await page.getByRole('button', { name: '終了', exact: true }).click()
    await page.getByText('（終了）').waitFor()
    await pause(1200)
    await shot('08-session-ended', { fullPage: true })

    await page.goto(ORIGIN)
    await page.getByText('実質スコアの推移').waitFor()
    await pause(1500)
    await shot('09-dashboard-after')
    await shot('09-dashboard-after-full', { fullPage: true })

    await page.goto(`${ORIGIN}/songs/${encodeURIComponent('天体観測')}`)
    await pause(1500)
    await shot('10-song-detail', { fullPage: true })

    // 別ブランド（JOYSOUND）の写真でも採点モードを判定できる場面。来店は開始しない
    await page.goto(`${ORIGIN}/sessions/new`)
    analysisRef.current = JOYSOUND_DETECTION
    await page.locator('#score-image').setInputFiles(path.join(PHOTO_DIR, JOYSOUND_DETECTION.file))
    await page.locator('#scoring-mode').waitFor()
    await pause(1500)
    await page.getByText('判定結果').scrollIntoViewIfNeeded()
    await shot('11-detected-joysound')
    await shot('11-detected-joysound-full', { fullPage: true })
    await pause()

    await context.close()
    await browser.close()
  } finally {
    server.kill('SIGTERM')
  }

  const [rawVideo] = readdirSync(path.join(OUT_DIR, 'video-raw'))
  renameSync(path.join(OUT_DIR, 'video-raw', rawVideo), path.join(OUT_DIR, 'demo.webm'))
  rmSync(path.join(OUT_DIR, 'video-raw'), { recursive: true })
}

await main()

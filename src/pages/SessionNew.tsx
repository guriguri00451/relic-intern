import { useCallback, useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { Camera, RotateCw } from 'lucide-react'
import { useNavigate } from 'react-router'
import { NativeSelect } from '@/components/session/NativeSelect'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/layout/PageHeader'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { repository } from '@/lib/repository'
import { analyzeScoreImage } from '@/lib/scoreImageAnalysis'
import {
  getModesByBrand,
  getScoringMode,
  type Brand,
  type ScoringModeId,
} from '@/lib/scoringModes'
import type { SessionDetailPrefill } from './SessionDetail'

type DetectionState =
  | { phase: 'idle' }
  | { phase: 'detecting' }
  | { phase: 'error'; message: string }
  | { phase: 'done' }

const BRAND_LABELS: Record<Brand, string> = { dam: 'DAM', joysound: 'JOYSOUND' }
const BRANDS: Brand[] = ['dam', 'joysound']

export function SessionNew() {
  const navigate = useNavigate()
  const [storeName, setStoreName] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [detection, setDetection] = useState<DetectionState>({ phase: 'idle' })
  const [brand, setBrand] = useState<Brand>('dam')
  const [modeId, setModeId] = useState<ScoringModeId | ''>('')
  const [machineModel, setMachineModel] = useState('')
  const [isSpecialMode, setIsSpecialMode] = useState(false)
  const [isModeUnread, setIsModeUnread] = useState(false)
  // 1曲目の写真は採点画面なので、曲名・点数もセッション画面の入力欄へ引き継ぐ
  const [firstSong, setFirstSong] = useState<SessionDetailPrefill | null>(null)
  const [isStarting, setIsStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)
  // 古い判定結果が新しい画像選択の結果を上書きしないための世代番号
  const detectionGeneration = useRef(0)

  useEffect(() => {
    if (!previewUrl) return
    return () => URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const runDetection = useCallback(async (image: File) => {
    const generation = ++detectionGeneration.current
    setDetection({ phase: 'detecting' })
    try {
      const result = await analyzeScoreImage(image)
      if (generation !== detectionGeneration.current) return
      setIsSpecialMode(result.isSpecialMode)
      setIsModeUnread(!result.isSpecialMode && result.scoringMode === null)
      setMachineModel('')
      setModeId(result.scoringMode ?? '')
      if (result.scoringMode) setBrand(getScoringMode(result.scoringMode).brand)
      setFirstSong({ songTitle: result.songTitle, rawScore: result.rawScore })
      setDetection({ phase: 'done' })
    } catch (error) {
      if (generation !== detectionGeneration.current) return
      const message = error instanceof Error ? error.message : '判定に失敗しました'
      setDetection({ phase: 'error', message })
    }
  }, [])

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0]
    if (!selected) return
    setFile(selected)
    setPreviewUrl(URL.createObjectURL(selected))
    setStartError(null)
    setFirstSong(null)
    void runDetection(selected)
  }

  function handleBrandChange(next: Brand) {
    setBrand(next)
    setModeId('')
    setMachineModel('')
  }

  function handleModeChange(next: ScoringModeId | '') {
    setModeId(next)
    setMachineModel('')
    setIsModeUnread(false)
    // 対象モードへ修正されたら補正対象外の扱いを解除する
    if (next) setIsSpecialMode(false)
  }

  async function handleStart() {
    if (!modeId || isSpecialMode) return
    setIsStarting(true)
    setStartError(null)
    try {
      const session = await repository.createSession({
        brand,
        scoring_mode: modeId,
        machine_model: machineModel || undefined,
        store_name: storeName,
      })
      // 画像は保存しない。プレビューの object URL をここで解放する
      if (previewUrl) URL.revokeObjectURL(previewUrl)
      setPreviewUrl(null)
      setFile(null)
      navigate(`/sessions/${session.id}`, { state: firstSong ?? undefined })
    } catch (error) {
      setStartError(error instanceof Error ? error.message : '来店の開始に失敗しました')
      setIsStarting(false)
    }
  }

  const candidateModels = modeId ? getScoringMode(modeId).candidateModels : []
  // 読み取りに失敗しても手動でモードを選べば始められるようにする（API 障害で来店を始められなくしない）
  const isModeFormVisible = detection.phase === 'done' || detection.phase === 'error'
  const canStart = isModeFormVisible && !!modeId && !isSpecialMode && !isStarting

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <PageHeader title="来店を始める" meta="1曲目の採点画面を撮ると、採点モードを読み取って記録を始められます。" />
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-10">
        <Step number={1} title="採点画面を撮影">
          <div className="space-y-2">
            <Label htmlFor="store-name">店舗名（任意）</Label>
            <Input
              id="store-name"
              value={storeName}
              maxLength={100}
              placeholder="例：渋谷センター街店"
              onChange={(event) => setStoreName(event.target.value)}
            />
          </div>
          <PhotoPicker previewUrl={previewUrl} onChange={handleFileChange} />
        </Step>

        <Step number={2} title="採点モードを確認">
          {detection.phase === 'idle' && (
            <p className="rounded-2xl border border-dashed p-5 text-sm text-muted-foreground">
              写真を選ぶと、ここに読み取った採点モードが表示されます。
            </p>
          )}
          {detection.phase === 'detecting' && (
            <div className="flex items-center gap-3 rounded-2xl bg-muted p-5">
              <span aria-hidden className="size-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <p role="status" className="text-sm font-medium">
                判定中…
              </p>
            </div>
          )}
          {detection.phase === 'error' && file && (
            <div className="space-y-3 rounded-2xl bg-destructive/8 p-4">
              <p role="alert" className="text-sm text-destructive">
                判定に失敗しました：{detection.message}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="outline" size="sm" onClick={() => void runDetection(file)}>
                  <RotateCw />
                  再試行
                </Button>
                <p className="text-xs text-muted-foreground">下で採点モードを選べば、そのまま開始できます。</p>
              </div>
            </div>
          )}
          {isModeFormVisible && (
            <div className="space-y-4">
              {isModeUnread && (
                <p role="status" className="rounded-xl bg-muted p-3 text-sm">
                  採点モードを読み取れませんでした。下で選んでください。
                </p>
              )}
              {isSpecialMode && (
                <p role="alert" className="rounded-xl bg-destructive/8 p-3 text-sm text-destructive">
                  補正対象外のモードです。記録できません（モードが違う場合は下で修正してください）。
                </p>
              )}
              <div className="space-y-2">
                <Label htmlFor="brand">ブランド</Label>
                <NativeSelect
                  id="brand"
                  value={brand}
                  onChange={(event) => handleBrandChange(event.target.value as Brand)}
                >
                  {BRANDS.map((value) => (
                    <option key={value} value={value}>
                      {BRAND_LABELS[value]}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-2">
                <Label htmlFor="scoring-mode">採点モード</Label>
                <NativeSelect
                  id="scoring-mode"
                  value={modeId}
                  onChange={(event) => handleModeChange(event.target.value as ScoringModeId | '')}
                >
                  <option value="">選択してください</option>
                  {getModesByBrand(brand).map((mode) => (
                    <option key={mode.id} value={mode.id}>
                      {mode.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-2">
                <Label htmlFor="machine-model">機種（任意）</Label>
                <NativeSelect
                  id="machine-model"
                  value={machineModel}
                  disabled={candidateModels.length === 0}
                  onChange={(event) => setMachineModel(event.target.value)}
                >
                  <option value="">未選択</option>
                  {candidateModels.map((model) => (
                    <option key={model} value={model}>
                      {model}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>
          )}
          {startError && (
            <p role="alert" className="text-sm text-destructive">
              {startError}
            </p>
          )}
          <Button size="lg" className="h-14 w-full rounded-2xl" disabled={!canStart} onClick={() => void handleStart()}>
            {isStarting ? '開始中…' : '来店を開始'}
          </Button>
        </Step>
      </div>
    </div>
  )
}

// 撮影 → モード確認 → 開始 は実際に順番がある操作なので、番号付きの手順として見せる
function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="flex items-center gap-3 text-base font-semibold">
        <span aria-hidden className="score flex size-7 items-center justify-center rounded-full bg-foreground text-base text-background">
          {number}
        </span>
        {title}
      </h2>
      {children}
    </section>
  )
}

function PhotoPicker({ previewUrl, onChange }: { previewUrl: string | null; onChange: (event: ChangeEvent<HTMLInputElement>) => void }) {
  return (
    <div className="space-y-2">
      {/* input は sr-only で残し、キーボード操作とラベル関連付けを保ったまま見た目だけ大きな撮影エリアにする */}
      <input id="score-image" type="file" accept="image/*" aria-label="採点画面の写真" onChange={onChange} className="peer sr-only" />
      <label
        htmlFor="score-image"
        className="group relative flex min-h-48 cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border-2 border-dashed border-input bg-muted/60 p-4 text-center transition-colors hover:border-primary/60 peer-focus-visible:border-ring peer-focus-visible:ring-3 peer-focus-visible:ring-ring/30"
      >
        {previewUrl ? (
          <>
            <img src={previewUrl} alt="選択した採点画面のプレビュー" className="max-h-72 w-full rounded-xl object-contain" />
            <span className="text-sm font-medium text-primary">別の写真を選ぶ</span>
          </>
        ) : (
          <>
            <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Camera aria-hidden className="size-6" />
            </span>
            <span className="font-semibold">採点画面を撮る・選ぶ</span>
            <span className="text-xs text-muted-foreground">曲名と点数が写るように撮ってください</span>
          </>
        )}
      </label>
      <p className="text-xs text-muted-foreground">写真は読み取りのために一時的に送信しますが、保存はされません。</p>
    </div>
  )
}

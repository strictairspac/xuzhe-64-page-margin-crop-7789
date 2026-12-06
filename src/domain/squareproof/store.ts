/** 方形团照样片工作台状态：规则版本、预览失效、出图中断/恢复 */
import { computed, reactive, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { assessViewport, squareSide } from './geometry'
import { auditPixels, buildManifest, exportProof, renderPreview, type Drawable } from './render'
import type {
  AuditEvent,
  ExportJob,
  FaceMark,
  PreviewSnapshot,
  Rect,
  ViewAssessment,
  ViewId,
  Viewport,
} from './types'

const STORAGE_KEY = 'xuzhe-64:squareproof:v1'
export const OUTPUT_SIZE = 650

type Persisted = {
  faces: FaceMark[]
  nameRect: Rect
  ruleVersion: number
  viewports: Viewport[]
  selectedView: ViewId
  preview: { viewId: ViewId; ruleVersion: number; faceIds: string[] } | null
  job: Pick<ExportJob, 'id' | 'viewId' | 'ruleVersion' | 'faceIds' | 'phase' | 'startedAt' | 'updatedAt' | 'holdReason'> | null
}

type ReactiveState = {
  sourceWidth: number
  sourceHeight: number
  nameRect: Rect
  faces: FaceMark[]
  viewports: Viewport[]
  selectedView: ViewId
  ruleVersion: number
  preview: PreviewSnapshot | null
  previewFresh: boolean
  job: ExportJob | null
  events: AuditEvent[]
}

function log(events: AuditEvent[], level: AuditEvent['level'], message: string) {
  events.unshift({ id: crypto.randomUUID(), at: new Date().toISOString(), level, message })
  if (events.length > 40) events.length = 40
}

export const useSquareProof = defineStore('squareproof', () => {
  // 原图与演示画面仅保存在内存（shallowRef），刷新后需重新载入，避免原像素落盘
  const source = shallowRef<Drawable | null>(null)
  const sceneLabel = shallowRef('')

  const state = reactive<ReactiveState>({
    sourceWidth: 0,
    sourceHeight: 0,
    nameRect: { x: 0, y: 0, width: 0, height: 0 },
    faces: [],
    viewports: [],
    selectedView: 'alpha',
    ruleVersion: 1,
    preview: null,
    previewFresh: false,
    job: null,
    events: [],
  })

  const persist = () => {
    if (!state.sourceWidth) return
    const data: Persisted = {
      faces: state.faces,
      nameRect: state.nameRect,
      ruleVersion: state.ruleVersion,
      viewports: state.viewports,
      selectedView: state.selectedView,
      preview: state.preview
        ? { viewId: state.preview.viewId, ruleVersion: state.preview.ruleVersion, faceIds: state.preview.faceIds }
        : null,
      job: state.job
        ? {
            id: state.job.id, viewId: state.job.viewId, ruleVersion: state.job.ruleVersion,
            faceIds: state.job.faceIds, phase: state.job.phase, startedAt: state.job.startedAt,
            updatedAt: state.job.updatedAt, holdReason: state.job.holdReason,
          }
        : null,
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    } catch {
      /* 几何存储失败不阻断内存演算 */
    }
  }

  const restore = (): Persisted | undefined => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      return raw ? (JSON.parse(raw) as Persisted) : undefined
    } catch {
      return undefined
    }
  }

  /** 载入演示团照或摄影师上传的原图 */
  function loadSource(drawable: Drawable, width: number, height: number, nameRect: Rect, seedFaces: FaceMark[], label: string) {
    source.value = drawable
    sceneLabel.value = label
    state.sourceWidth = width
    state.sourceHeight = height
    state.nameRect = nameRect

    const side = squareSide(width, height)
    const isSquare = width - side === 0
    // 甲：方形裁框靠中右，裁净左侧路人（校名同时被切）
    // 乙：方形裁框靠左，留全校名，路人全部入画
    // 正方形源图没有水平移动空间，两取景位重合，此时只能靠遮罩处置
    const viewports: Viewport[] = [
      { id: 'alpha', name: '取景位甲 · 裁净路人', anchorXPercent: isSquare ? 0 : 92, approved: true },
      { id: 'beta', name: '取景位乙 · 留全校名', anchorXPercent: 0, approved: true },
    ]

    const saved = restore()
    if (saved && saved.viewports.length === 2) {
      // 兼容旧持久化格式（取景位曾以 originX 像素存储）
      state.viewports = saved.viewports.map(vp =>
        typeof (vp as Viewport & { originX?: number }).anchorXPercent === 'number'
          ? vp
          : { ...vp, anchorXPercent: vp.id === 'alpha' ? 92 : 0 },
      )
      state.faces = saved.faces
      state.ruleVersion = saved.ruleVersion
      state.selectedView = saved.selectedView
      state.job = saved.job
        ? { ...saved.job, downloadUrl: '', fileName: '', manifest: null }
        : null
      log(state.events, 'info', `已恢复上次工作台（遮脸规则 v${saved.ruleVersion}）；原图仅存内存，请确认画面与圈选一致。`)
      if (state.job && ['rendering', 'verifying'].includes(state.job.phase)) {
        state.job.phase = 'interrupted'
        state.job.holdReason = '出图过程中断，恢复前需重新核对禁拍区。'
      }
      invalidatePreview('原图重新载入，旧预览已失效，请重算。')
    } else {
      state.viewports = viewports
      state.faces = seedFaces
      state.ruleVersion = 1
      state.selectedView = 'alpha'
      state.job = null
      state.preview = null
      state.previewFresh = false
      log(state.events, 'info', `${label} 已载入，圈入 ${seedFaces.length} 个禁拍区，遮脸规则 v1 生效。`)
    }
    persist()
  }

  const currentViewport = computed<Viewport | undefined>(() =>
    state.viewports.find(item => item.id === state.selectedView),
  )

  const assessment = computed<ViewAssessment | null>(() => {
    if (!source.value || !currentViewport.value || !state.sourceWidth) return null
    return assessViewport(
      currentViewport.value,
      state.sourceWidth,
      state.sourceHeight,
      state.faces,
      state.nameRect,
    )
  })

  const assessments = computed<ViewAssessment[]>(() =>
    state.viewports
      .map(vp =>
        source.value
          ? assessViewport(vp, state.sourceWidth, state.sourceHeight, state.faces, state.nameRect)
          : null,
      )
      .filter((item): item is ViewAssessment => item !== null),
  )

  function selectView(id: ViewId) {
    if (state.selectedView === id) return
    state.selectedView = id
    invalidatePreview(`已切换到${id === 'alpha' ? '甲' : '乙'}取景位，请重算该构图的预览。`)
    persist()
  }

  /** 规则变更统一入口：版本号 +1，旧预览与在途出图立即失效，出图暂停 */
  function bumpRule(reason: string) {
    state.ruleVersion += 1
    if (state.job && !['done', 'rejected'].includes(state.job.phase)) {
      state.job.phase = 'rejected'
      state.job.holdReason = `遮脸规则已更新（${reason}），旧出图任务作废，重算前暂停出图。`
      log(state.events, 'block', state.job.holdReason)
    }
    invalidatePreview(`遮脸规则更新为 v${state.ruleVersion}：${reason}，旧预览已失效。`)
    persist()
  }

  function invalidatePreview(reason: string) {
    if (state.previewFresh || state.preview) log(state.events, 'warn', reason)
    state.previewFresh = false
    state.preview = null
  }

  function addFace(rect: Rect, label: string) {
    const face: FaceMark = { id: crypto.randomUUID(), rect, label, ruleVersion: state.ruleVersion }
    state.faces.push(face)
    bumpRule(`圈入新禁拍区「${label}」`)
  }

  function removeFace(id: string) {
    const face = state.faces.find(item => item.id === id)
    if (!face) return
    state.faces = state.faces.filter(item => item.id !== id)
    bumpRule(`移除禁拍区「${face.label}」`)
  }

  /** 重算预览：按当前规则与圈选烘焙安全画面 */
  function recomputePreview() {
    if (!source.value || !assessment.value) return '请先载入原图。'
    const result = assessment.value
    const dataUrl = renderPreview(source.value, result, 480)
    state.preview = {
      id: crypto.randomUUID(),
      viewId: result.id,
      ruleVersion: state.ruleVersion,
      faceIds: state.faces.map(face => face.id),
      at: new Date().toISOString(),
      dataUrl,
      assessment: JSON.parse(JSON.stringify(result)) as ViewAssessment,
    }
    state.previewFresh = true
    log(state.events, 'info', `预览已按遮脸规则 v${state.ruleVersion} 重算（${result.name}）。`)
    persist()
    return ''
  }

  /** 启动出图：仅当预览与当前规则一致时允许 */
  function startExport(): string {
    if (!source.value || !assessment.value) return '请先载入原图并选择取景位。'
    if (!state.previewFresh || !state.preview) return '预览已失效，请先按最新遮脸规则重算预览。'
    if (state.preview.ruleVersion !== state.ruleVersion) return '预览基于旧规则，请重算后再出图。'
    if (state.preview.viewId !== state.selectedView) return '预览与当前取景位不一致，请重算。'

    const job: ExportJob = {
      id: crypto.randomUUID(),
      viewId: state.selectedView,
      ruleVersion: state.ruleVersion,
      faceIds: state.faces.map(face => face.id),
      phase: 'rendering',
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      holdReason: '',
      downloadUrl: '',
      fileName: '',
      manifest: null,
    }
    state.job = job
    log(state.events, 'info', `出图已启动（${assessment.value.name}，规则 v${state.ruleVersion}）。`)
    persist()
    return ''
  }

  /** 模拟出图中断 */
  function interruptExport() {
    if (!state.job || !['rendering', 'verifying'].includes(state.job.phase)) return
    state.job.phase = 'interrupted'
    state.job.updatedAt = new Date().toISOString()
    state.job.holdReason = '出图中断，等待恢复并重新核对禁拍区。'
    log(state.events, 'warn', '出图过程中断，已暂停，产物尚未生成。')
    persist()
  }

  /**
   * 恢复出图：先核对这张样片有没有漏掉新圈的人，再做像素核验与导出。
   * 规则版本变化或禁拍区清单变化一律阻断，要求重算预览。
   */
  async function resumeExport(): Promise<string> {
    if (!state.job) return '没有可恢复的出图任务。'
    if (state.job.phase !== 'interrupted') return '当前任务不在中断状态。'
    if (!source.value || !assessment.value) return '原图不在内存，请重新载入。'

    // 恢复核对 1：这张样片有没有漏掉新圈的人（独立于版本号，优先核对）
    const currentIds = state.faces.map(face => face.id).sort()
    const jobIds = [...state.job.faceIds].sort()
    const added = currentIds.filter(id => !jobIds.includes(id))
    const removed = jobIds.filter(id => !currentIds.includes(id))
    if (added.length || removed.length) {
      state.job.phase = 'rejected'
      const names = added
        .map(id => state.faces.find(face => face.id === id)?.label ?? id)
        .join('、')
      state.job.holdReason = `恢复核对发现这张样片漏掉新圈的人（新增 ${added.length}${names ? '：' + names : ''}、移除 ${removed.length}），请重算预览后重新出图。`
      log(state.events, 'block', state.job.holdReason)
      persist()
      return state.job.holdReason
    }
    // 恢复核对 2：遮脸规则版本
    if (state.job.ruleVersion !== state.ruleVersion) {
      state.job.phase = 'rejected'
      state.job.holdReason = `遮脸规则已从 v${state.job.ruleVersion} 更新到 v${state.ruleVersion}，请重算预览后重新出图。`
      log(state.events, 'block', state.job.holdReason)
      persist()
      return state.job.holdReason
    }
    // 恢复核对 3：当前取景位与任务一致
    if (state.job.viewId !== state.selectedView) {
      state.job.phase = 'rejected'
      state.job.holdReason = '当前取景位与中断任务不一致，请重算预览后重新出图。'
      log(state.events, 'block', state.job.holdReason)
      persist()
      return state.job.holdReason
    }

    state.job.phase = 'verifying'
    state.job.updatedAt = new Date().toISOString()
    log(state.events, 'info', '恢复核对通过：未发现新圈的人，开始像素核验与导出。')

    try {
      const result = assessment.value
      const audit = auditPixels(source.value, result, OUTPUT_SIZE)
      if (!audit.passed) {
        state.job.phase = 'rejected'
        state.job.holdReason = '像素核验未通过：遮罩区仍存在透明像素或源图原像素，已阻断导出。'
        log(state.events, 'block', state.job.holdReason)
        persist()
        return state.job.holdReason
      }
      const { blob } = await exportProof(source.value, result, OUTPUT_SIZE)
      const manifest = buildManifest(state.job.id, result, OUTPUT_SIZE, state.ruleVersion, audit)
      manifest.sourceWidth = state.sourceWidth
      manifest.sourceHeight = state.sourceHeight

      if (state.job.downloadUrl) URL.revokeObjectURL(state.job.downloadUrl)
      state.job.downloadUrl = URL.createObjectURL(blob)
      state.job.fileName = `团照方形样片_${result.id}_规则v${state.ruleVersion}.png`
      state.job.manifest = manifest
      state.job.phase = 'done'
      state.job.updatedAt = new Date().toISOString()
      state.job.holdReason = ''
      log(state.events, 'info', `导出完成：${audit.checkedBlocks} 个遮罩区像素核验通过，产物为无元数据单层 PNG。`)
      persist()
      return ''
    } catch (error) {
      state.job.phase = 'rejected'
      state.job.holdReason = `导出失败：${(error as Error).message}`
      log(state.events, 'block', state.job.holdReason)
      persist()
      return state.job.holdReason
    }
  }

  function dismissJob() {
    if (state.job?.downloadUrl) URL.revokeObjectURL(state.job.downloadUrl)
    state.job = null
    persist()
  }

  function downloadManifest() {
    if (!state.job?.manifest) return
    const blob = new Blob([JSON.stringify(state.job.manifest, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `团照样片交接凭证_${state.job.id.slice(0, 8)}.json`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return {
    source, sceneLabel, state,
    currentViewport, assessment, assessments,
    loadSource, selectView, addFace, removeFace, recomputePreview,
    startExport, interruptExport, resumeExport, dismissJob, downloadManifest,
    persist,
  }
})

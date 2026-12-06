/**
 * 状态机自检：规则版本失效、暂停出图、中断恢复核对（真实 Pinia + Canvas 桩）
 */
import { createPinia, setActivePinia } from 'pinia'
import { useSquareProof, OUTPUT_SIZE } from '../../src/domain/squareproof/store'

let failures = 0
function assert(cond: unknown, message: string) {
  if (!cond) { failures++; console.error(`✘ ${message}`) } else console.log(`✓ ${message}`)
}
async function nextTick() { await new Promise(resolve => setTimeout(resolve, 0)) }

type Pixel = { r: number; g: number; b: number; a: number }
class FakeCtx {
  data: Pixel[]
  fillColor = '#000000'
  lineWidth = 1
  constructor(public canvas: FakeCanvas) {
    this.data = Array.from({ length: canvas.width * canvas.height }, () => ({ r: 180, g: 170, b: 160, a: 255 }))
  }
  set fillStyle(v: string) { this.fillColor = v }
  set strokeStyle(v: string) { this.fillColor = v }
  createLinearGradient() { return { addColorStop() {} } }
  clearRect() { for (const p of this.data) { p.r = 0; p.g = 0; p.b = 0; p.a = 0 } }
  fillRect(x: number, y: number, w: number, h: number) {
    const n = parseInt(this.fillColor.replace('#', '').slice(0, 2), 16) || 0
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      if (xx >= 0 && yy >= 0 && xx < this.canvas.width && yy < this.canvas.height) {
        const p = this.data[yy * this.canvas.width + xx]
        p.r = n; p.g = n; p.b = n; p.a = 255
      }
    }
  }
  strokeRect(x: number, y: number, w: number, h: number) { this.fillRect(x, y, w, h) }
  drawImage(src: FakeCanvas, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number) {
    for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
      const sp = src.ctx.data[(Math.round(sy + (y / dh) * sh)) * src.width + Math.round(sx + (x / dw) * sw)]
      const dp = this.data[(dy + y) * this.canvas.width + (dx + x)]
      dp.r = sp.r; dp.g = sp.g; dp.b = sp.b; dp.a = sp.a
    }
  }
  getImageData(x: number, y: number, w: number, h: number) {
    const out: number[] = []
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      const p = this.data[yy * this.canvas.width + xx]
      out.push(p.r, p.g, p.b, p.a)
    }
    return { data: new Uint8ClampedArray(out), width: w, height: h }
  }
  beginPath() {} arc() {} fill() {} stroke() {} fillText() {} setLineDash() {} save() {} restore() {}
}
class FakeCanvas {
  private _w: number; private _h: number; ctx: FakeCtx
  constructor(w = 0, h = 0) { this._w = w; this._h = h; this.ctx = new FakeCtx(this) }
  get width() { return this._w }
  set width(v: number) { this._w = v; this.ctx = new FakeCtx(this) }
  get height() { return this._h }
  set height(v: number) { this._h = v; this.ctx = new FakeCtx(this) }
  getContext() { return this.ctx }
  toDataURL() { return 'data:image/png;base64,FAKE' }
  toBlob(cb: (b: Blob | null) => void) { cb(new Blob([new Uint8Array(8)], { type: 'image/png' })) }
}

// localStorage 桩：验证几何会持久化、像素不会
const memory = new Map<string, string>()
;(globalThis as any).localStorage = {
  getItem: (k: string) => (memory.has(k) ? memory.get(k)! : null),
  setItem: (k: string, v: string) => { memory.set(k, v) },
  removeItem: (k: string) => { memory.delete(k) },
}
;(globalThis as any).HTMLCanvasElement = FakeCanvas
;(globalThis as any).document = { createElement: () => new FakeCanvas() }
;(globalThis as any).URL = { ...URL, createObjectURL: () => 'blob:fake', revokeObjectURL() {} }

setActivePinia(createPinia())
const proof = useSquareProof()

const W = 1000, H = 650
const source = new FakeCanvas(W, H)
const nameRect = { x: 40, y: 250, width: 190, height: 70 }
const seedFaces = [
  { id: 'f1', rect: { x: 52, y: 360, width: 58, height: 150 }, label: '路人甲', ruleVersion: 1 },
  { id: 'f2', rect: { x: 138, y: 372, width: 56, height: 142 }, label: '路人乙', ruleVersion: 1 },
  { id: 'f3', rect: { x: 224, y: 356, width: 60, height: 156 }, label: '路人丙', ruleVersion: 1 },
]
proof.loadSource(source, W, H, nameRect, seedFaces, '测试团照')
assert(proof.state.ruleVersion === 1, '初始遮脸规则为 v1')
assert(proof.state.faces.length === 3, '载入 3 个禁拍区')

// 流程一：未重算预览前禁止出图
let err = proof.startExport()
assert(!!err, '没有有效预览时启动出图被拒绝')

// 切到乙并重算预览
proof.selectView('beta')
assert(!proof.state.previewFresh, '切换取景位使预览失效')
err = proof.recomputePreview()
assert(!err && proof.state.previewFresh, '重算后预览恢复有效')

// 流程二：规则更新后旧预览失效、在途出图暂停
err = proof.startExport()
assert(!err && proof.state.job?.phase === 'rendering', '有效预览下成功启动出图')
proof.addFace({ x: 300, y: 300, width: 62, height: 170 }, '路人丁')
assert(proof.state.ruleVersion === 2, '圈入新路人使规则版本升到 v2')
assert(!proof.state.previewFresh, '规则更新后旧预览立即失效')
assert(proof.state.job?.phase === 'rejected', '在途出图因规则更新被阻断（暂停出图）')
err = proof.startExport()
assert(!!err, '预览失效期间无法再次启动出图')

// 流程三：重算 → 启动 → 中断 → 恢复核对发现新圈的人
proof.recomputePreview()
proof.startExport()
assert(proof.state.job?.ruleVersion === 2 && proof.state.job.phase === 'rendering', '新任务基于 v2 启动')
proof.interruptExport()
assert(proof.state.job?.phase === 'interrupted', '出图中断进入待恢复状态')

// 3a. 人员清单核对独立于版本号：人为把在途任务的版本对齐、但快照少一个人
const interruptedJob = proof.state.job!
interruptedJob.ruleVersion = proof.state.ruleVersion
interruptedJob.faceIds = interruptedJob.faceIds.slice(0, -1) // 模拟任务快照漏掉最新圈入的路人
err = await proof.resumeExport()
assert(!!err && /漏掉新圈的人/.test(proof.state.job!.holdReason), '版本一致但人员变化时，恢复核对仍识别漏掉的新圈路人')
assert(proof.state.job?.phase === 'rejected', '发现新圈的人后阻断恢复')

// 中断后又圈入一人，恢复必须被拦截
proof.addFace({ x: 700, y: 320, width: 50, height: 140 }, '路人戊')
assert(proof.state.ruleVersion === 3, '再次圈人规则升到 v3')
err = await proof.resumeExport()
assert(!!err && proof.state.job?.phase === 'rejected', '恢复核对发现规则/清单变化，阻断恢复')
assert(/规则|清单|新圈/.test(proof.state.job.holdReason), `阻断原因明确：${proof.state.job.holdReason}`)

// 流程四：干净重算后中断恢复成功，产物通过像素核验
proof.recomputePreview()
proof.startExport()
proof.interruptExport()
const err2 = await proof.resumeExport()
await nextTick()
assert(!err2 && proof.state.job?.phase === 'done', '无变化时恢复成功并完成导出')
assert(proof.state.job?.manifest?.pixelAudit.passed === true, '导出产物像素核验通过')
// 乙裁框 0-650：路人甲乙丙丁入画（4 处遮罩），路人戊在 x700 框外
assert(proof.state.job?.manifest?.blocks.length === 4, `乙位遮罩区数量为 4（实得 ${proof.state.job?.manifest?.blocks.length}）`)
assert(proof.state.job?.manifest?.schoolNameComplete === true, '乙位校名完整写入交接凭证')
assert(proof.state.job?.downloadUrl.startsWith('blob:'), '生成可下载的内存产物 URL')

// 流程五：甲位导出——原始三人均被裁净，但新圈的丁、戊入画需遮罩
proof.selectView('alpha')
const alphaAssessment = proof.assessment
const originalThree = alphaAssessment!.faces.filter(f => ['f1', 'f2', 'f3'].includes(f.faceId))
assert(originalThree.every(f => !f.inside), '甲位仍将最初三名路人完全裁净（零原像素进入产物）')
proof.recomputePreview()
proof.startExport()
proof.interruptExport()
const err3 = await proof.resumeExport()
await nextTick()
if (err3) console.log('甲位恢复错误:', err3)
assert(proof.state.job?.phase === 'done' && proof.state.job.manifest?.blocks.length === 2, `甲位恢复导出成功，新圈 2 人入画遮罩（实得 ${proof.state.job?.manifest?.blocks.length}）`)
assert(proof.state.job.manifest.schoolNameComplete === false, '甲位凭证记录校名不完整')
assert(proof.state.job.manifest.outputSize === OUTPUT_SIZE, '产物为规定方形边长')

// 持久化内容不含图像 dataURL / blob
const saved = memory.get('xuzhe-64:squareproof:v1')!
assert(!saved.includes('data:image') && !saved.includes('blob:'), '本地存储只含几何，不含任何像素数据')
assert(saved.includes('"ruleVersion":3'), '规则版本已持久化')

console.log(failures ? `\n${failures} 项状态机自检失败` : '\n全部状态机自检通过')
if (failures) process.exit(1)

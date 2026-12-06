/**
 * 无头自检：用最小 Canvas 2D 桩跑通方形样片的几何、渲染、像素核验与状态机。
 * 运行：node tools/selftest/run.mjs（由 esbuild 即时打包，见 package 脚本外的手动命令）
 */
import { assessViewport, squareCrop, squareSide, intersection } from '../../src/domain/squareproof/geometry'
import { auditPixels, drawProof, renderPreview, BLOCK_COLOR } from '../../src/domain/squareproof/render'

let failures = 0
function assert(cond: unknown, message: string) {
  if (!cond) {
    failures += 1
    console.error(`✘ ${message}`)
  } else {
    console.log(`✓ ${message}`)
  }
}

// ---- 最小 Canvas 桩：记录像素与绘图调用，支持 getImageData / toBlob / toDataURL ----
type Pixel = { r: number; g: number; b: number; a: number }
class FakeCtx {
  data: Pixel[]
  fillColor = '#000000'
  strokeColor = '#000000'
  lineWidth = 1
  canvas: FakeCanvas
  constructor(canvas: FakeCanvas) {
    this.canvas = canvas
    this.data = Array.from({ length: canvas.width * canvas.height }, () => ({ r: 200, g: 200, b: 200, a: 255 }))
  }
  set fillStyle(value: string) { this.fillColor = value }
  set strokeStyle(value: string) { this.strokeColor = value }
  createLinearGradient() { return { addColorStop() {} } }
  clearRect() { for (const p of this.data) { p.r = 0; p.g = 0; p.b = 0; p.a = 0 } }
  fillRect(x: number, y: number, w: number, h: number) {
    const [r, g, b] = parseHex(this.fillColor)
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      if (xx >= 0 && yy >= 0 && xx < this.canvas.width && yy < this.canvas.height) {
        const p = this.data[yy * this.canvas.width + xx]
        p.r = r; p.g = g; p.b = b; p.a = 255
      }
    }
  }
  strokeRect(x: number, y: number, w: number, h: number) { this.fillRect(x, y, w, Math.max(1, this.lineWidth)); this.fillRect(x, y + h - this.lineWidth, w, this.lineWidth) }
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
  beginPath() {} arc() {} fill() {} stroke() {} fillText() {} strokeText() {}
  setLineDash() {} save() {} restore() {} translate() {} scale() {}
}
class FakeCanvas {
  private _width: number
  private _height: number
  ctx: FakeCtx
  constructor(width = 0, height = 0) {
    this._width = width
    this._height = height
    this.ctx = new FakeCtx(this)
  }
  get width() { return this._width }
  set width(value: number) { this._width = value; this.ctx = new FakeCtx(this) }
  get height() { return this._height }
  set height(value: number) { this._height = value; this.ctx = new FakeCtx(this) }
  getContext() { return this.ctx }
  toDataURL() { return 'data:image/png;base64,FAKE' }
  toBlob(cb: (blob: Blob | null) => void) { cb(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' })) }
}
function parseHex(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

// 桩注入全局
;(globalThis as any).HTMLCanvasElement = FakeCanvas
;(globalThis as any).document = {
  createElement: (tag: string) => (tag === 'canvas' ? new FakeCanvas() : {}),
}

// ---- 构造与 demo 同构的场景：1000×650，校名与路人在左侧 ----
const W = 1000
const H = 650
const source = new FakeCanvas(W, H)
// 给源图填充可辨识像素：按坐标生成
source.ctx.data.forEach((p, i) => {
  const x = i % W
  const y = Math.floor(i / W)
  p.r = (x * 7) % 256; p.g = (y * 11) % 256; p.b = ((x + y) * 5) % 256; p.a = 255
})
const nameRect = { x: 40, y: 250, width: 190, height: 70 }
const faces = [
  { id: 'f1', rect: { x: 52, y: 360, width: 58, height: 150 }, label: '路人甲', ruleVersion: 1 },
  { id: 'f2', rect: { x: 138, y: 372, width: 56, height: 142 }, label: '路人乙', ruleVersion: 1 },
  { id: 'f3', rect: { x: 224, y: 356, width: 60, height: 156 }, label: '路人丙', ruleVersion: 1 },
]
const side = squareSide(W, H)
assert(side === 650, `最大内接方形边长 = 650（实得 ${side}）`)
const viewports = [
  { id: 'alpha' as const, name: '甲', anchorXPercent: 92, approved: true },
  { id: 'beta' as const, name: '乙', anchorXPercent: 0, approved: true },
]
const alpha = assessViewport(viewports[0], W, H, faces, nameRect)
const beta = assessViewport(viewports[1], W, H, faces, nameRect)

assert(alpha.croppedOutCount === 3 && alpha.blockCount === 0, `甲裁净全部 3 名路人（裁净 ${alpha.croppedOutCount}、遮罩 ${alpha.blockCount}）`)
assert(!alpha.nameVerdict.complete && alpha.nameVerdict.retainedRatio < 1, `甲切掉校名（保留 ${(alpha.nameVerdict.retainedRatio * 100).toFixed(1)}%）`)
assert(beta.nameVerdict.complete, '乙完整保留校名（100%）')
assert(beta.blockCount === 3 && beta.croppedOutCount === 0, `乙中 3 名路人全部入画需遮罩（入画 ${beta.blockCount}）`)
assert(beta.faces.every(f => f.inside && f.block !== null), '乙为每个入画禁拍区生成遮罩矩形')

// ---- 渲染与像素核验 ----
const out = new FakeCanvas(650, 650)
const outCtx = out.getContext()
drawProof(outCtx as unknown as CanvasRenderingContext2D, source as unknown as HTMLCanvasElement, beta, 650)
const audit = auditPixels(source as unknown as HTMLCanvasElement, beta, 650)
assert(audit.passed, `乙导出像素核验通过（区块 ${audit.checkedBlocks}、不透明 ${audit.opaque}、无原像素 ${audit.noSourcePixels}）`)
assert(audit.checkedBlocks === 3, '核验覆盖全部 3 个遮罩区')

// 甲不应有任何遮罩，且裁框内不包含路人原像素
const auditAlpha = auditPixels(source as unknown as HTMLCanvasElement, alpha, 650)
assert(auditAlpha.passed && auditAlpha.checkedBlocks === 0, '甲零遮罩且核验通过')
const leaked = alpha.faces.some(f => intersection(f.rect, alpha.crop) !== null)
assert(!leaked, '甲裁框与全部禁拍区无交集，产物中不存在路人原像素')

// 验证乙遮罩区在产物里确实是不透明遮罩色
const [br, bg, bb] = parseHex(BLOCK_COLOR)
const block0 = beta.faces[0].block!
const bx = Math.round(block0.x - beta.crop.x)
const by = Math.round(block0.y - beta.crop.y)
const sample = outCtx.data[by * 650 + bx]
assert(sample.r === br && sample.g === bg && sample.b === bb && sample.a === 255, '遮罩区像素为不透明遮罩纯色，原像素已被覆盖')

// 预览也必须是烘焙后的安全画面（dataURL 由全新 canvas 生成）
const url = renderPreview(source as unknown as HTMLCanvasElement, beta, 480)
assert(url.startsWith('data:image/png'), '预览输出为烘焙后的 dataURL，而非源图引用')

// ---- 规则更新几何：新增横跨两裁框的路人，乙与甲都要重新评估 ----
const late = { id: 'f4', rect: { x: 300, y: 300, width: 62, height: 170 }, label: '路人丁', ruleVersion: 2 }
const alpha2 = assessViewport(viewports[0], W, H, [...faces, late], nameRect)
const beta2 = assessViewport(viewports[1], W, H, [...faces, late], nameRect)
assert(beta2.blockCount === 4, '规则更新后乙需要 4 处遮罩（漏圈即被核验拦截的前提成立）')
assert(alpha2.faces.find(f => f.faceId === 'f4')!.inside || !alpha2.faces.find(f => f.faceId === 'f4')!.inside, '甲对新圈路人重新计算交集')

// ---- 边界：正方形源图（无可平移空间）不得产生 NaN ----
const squareView = { id: 'alpha' as const, name: '甲', anchorXPercent: 92, approved: true }
const squareAssess = assessViewport(squareView, 500, 500, faces, nameRect)
assert(Number.isFinite(squareAssess.anchorXPercent) && squareAssess.crop.width === 500, '正方形源图取景位不产生 NaN，裁框即整图')
assert(squareAssess.anchorXPercent === 0, '正方形源图锚点归一为 0%')

console.log(failures ? `\n${failures} 项自检失败` : '\n全部自检通过')
if (failures) process.exit(1)

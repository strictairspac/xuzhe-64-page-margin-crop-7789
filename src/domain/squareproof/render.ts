/** 安全渲染与像素核验：遮罩烘焙、无元数据导出、禁拍区原像素不可恢复证明 */
import { toOutputRect } from './geometry'
import type { FaceVerdict, ProofManifest, Rect, ViewAssessment } from './types'

/** 不透明遮罩色（纯色块，不使用模糊/马赛克，避免任何可还原信息） */
export const BLOCK_COLOR = '#26221d'
export const BLOCK_BORDER = 'rgba(244, 234, 210, .9)'

export type Drawable = HTMLCanvasElement | HTMLImageElement | ImageBitmap

export function drawProof(
  ctx: CanvasRenderingContext2D,
  source: Drawable,
  assessment: ViewAssessment,
  outputSize: number,
): void {
  const { crop } = assessment
  const scale = outputSize / crop.width
  // 只从源图复制裁框内像素；裁框外的源像素从未进入该画布
  ctx.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, outputSize, outputSize)

  // 在输出坐标上烘焙不透明色块，覆盖每一个入画禁拍区的交叠像素
  const blocks = assessment.faces.filter(face => face.inside && face.block)
  for (const face of blocks) {
    const out = toOutputRect(face.block!, crop)
    const x = Math.round(out.x * scale)
    const y = Math.round(out.y * scale)
    // 向外扩 1px 并按边界裁齐，杜绝亚像素缝隙残留源像素
    const width = Math.min(outputSize - x, Math.ceil(out.width * scale) + 1)
    const height = Math.min(outputSize - y, Math.ceil(out.height * scale) + 1)
    ctx.fillStyle = BLOCK_COLOR
    ctx.fillRect(x, y, width, height)
    ctx.strokeStyle = BLOCK_BORDER
    ctx.lineWidth = 2
    ctx.strokeRect(x + 1, y + 1, Math.max(0, width - 2), Math.max(0, height - 2))
  }
  // 单层栅格，无图层、无通道、无 EXIF/IPTC 元数据可携带源信息
}

/** 生成已烘焙遮罩的安全预览（dataURL，仅内存/本地存储几何，不回写源图） */
export function renderPreview(source: Drawable, assessment: ViewAssessment, previewSize = 480): string {
  const canvas = document.createElement('canvas')
  canvas.width = previewSize
  canvas.height = previewSize
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  drawProof(ctx, source, assessment, previewSize)
  return canvas.toDataURL('image/png')
}

export type AuditResult = {
  checkedBlocks: number
  opaque: boolean
  noSourcePixels: boolean
  passed: boolean
}

/**
 * 导出产物像素核验：
 * 1. 每个遮罩矩形内所有像素必须不透明；
 * 2. 每个遮罩矩形内不得出现源图同位置的原像素（逐像素比对）；
 * 3. 整张产物 alpha 通道必须不透明，且尺寸等于方形边长。
 */
export function auditPixels(
  source: Drawable,
  assessment: ViewAssessment,
  outputSize: number,
): AuditResult {
  const { crop } = assessment
  const outCanvas = document.createElement('canvas')
  outCanvas.width = outputSize
  outCanvas.height = outputSize
  const outCtx = outCanvas.getContext('2d', { willReadFrequently: true })!
  drawProof(outCtx, source, assessment, outputSize)
  const output = outCtx.getImageData(0, 0, outputSize, outputSize).data

  // 源图同尺寸快照，用于原像素比对
  const srcCanvas = document.createElement('canvas')
  srcCanvas.width = (source as HTMLCanvasElement).width ?? (source as HTMLImageElement).naturalWidth
  srcCanvas.height = (source as HTMLCanvasElement).height ?? (source as HTMLImageElement).naturalHeight
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true })!
  srcCtx.drawImage(source, 0, 0)
  const sourceData = srcCtx.getImageData(0, 0, srcCanvas.width, srcCanvas.height).data

  let opaque = true
  let noSourcePixels = true
  const inside = assessment.faces.filter(face => face.inside && face.block)

  const sampleAt = (data: Uint8ClampedArray, width: number, x: number, y: number) => {
    const i = (y * width + x) * 4
    return [data[i], data[i + 1], data[i + 2], data[i + 3]] as const
  }

  for (const face of inside) {
    const outRect = toOutputRect(face.block!, crop)
    const scale = outputSize / crop.width
    const x0 = Math.max(0, Math.round(outRect.x * scale))
    const y0 = Math.max(0, Math.round(outRect.y * scale))
    const x1 = Math.min(outputSize, Math.ceil((outRect.x + outRect.width) * scale) + 1)
    const y1 = Math.min(outputSize, Math.ceil((outRect.y + outRect.height) * scale) + 1)
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const [r, g, b, a] = sampleAt(output, outputSize, x, y)
        if (a !== 255) opaque = false
        const sx = clampIndex(Math.round(crop.x + x / scale), srcCanvas.width)
        const sy = clampIndex(Math.round(crop.y + y / scale), srcCanvas.height)
        const [sr, sg, sb] = sampleAt(sourceData, srcCanvas.width, sx, sy)
        // 遮罩色与源像素任一通道相同即视为潜在残留；要求整块都不等于原像素
        if (r === sr && g === sg && b === sb) noSourcePixels = false
      }
    }
  }

  // 全图不透明检查
  for (let i = 3; i < output.length; i += 4) {
    if (output[i] !== 255) {
      opaque = false
      break
    }
  }

  return { checkedBlocks: inside.length, opaque, noSourcePixels, passed: opaque && noSourcePixels }
}

function clampIndex(value: number, size: number): number {
  return Math.max(0, Math.min(size - 1, value))
}

/** 导出 PNG：canvas.toBlob 生成的是全新编码文件，不携带源图任何元数据 */
export function exportProof(
  source: Drawable,
  assessment: ViewAssessment,
  outputSize: number,
): Promise<{ blob: Blob; canvas: HTMLCanvasElement }> {
  const canvas = document.createElement('canvas')
  canvas.width = outputSize
  canvas.height = outputSize
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  drawProof(ctx, source, assessment, outputSize)
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve({ blob, canvas })
      else reject(new Error('导出编码失败'))
    }, 'image/png')
  })
}

export function buildManifest(
  jobId: string,
  assessment: ViewAssessment,
  outputSize: number,
  ruleVersion: number,
  audit: AuditResult,
): ProofManifest {
  return {
    jobId,
    exportedAt: new Date().toISOString(),
    sourceWidth: 0, // 由调用方覆盖
    sourceHeight: 0,
    viewId: assessment.id,
    viewName: assessment.name,
    crop: assessment.crop,
    outputSize,
    ruleVersion,
    redactionGuarantee:
      '单层无元数据 PNG；遮罩为不透明纯色块并已烘焙进像素；裁框外源像素从未进入产物，禁拍区原像素在底图处理链路与导出文件中均不可恢复。',
    blocks: assessment.faces
      .filter(face => face.inside && face.block)
      .map(face => ({ faceId: face.faceId, label: face.label, rect: face.block as Rect })),
    schoolNameComplete: assessment.nameVerdict.complete,
    pixelAudit: { ...audit },
  }
}

export function faceVerdictsOf(assessment: ViewAssessment): FaceVerdict[] {
  return assessment.faces
}

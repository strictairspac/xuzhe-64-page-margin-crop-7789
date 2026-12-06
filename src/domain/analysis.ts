import type { Item, Parameters, Result } from '../core/types'

type Box = { x: number; y: number; width: number; height: number }

function intersectionArea(a: Box, b: Box) {
  const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x))
  const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
  return width * height
}

function preview(item: Item, ratio: number, anchorX: number, anchorY: number) {
  const width = Number(item.values.width)
  const height = Number(item.values.height)
  const cropW = Math.min(width, height * ratio)
  const cropH = Math.min(height, width / ratio)
  const crop = { x: (width - cropW) * anchorX, y: (height - cropH) * anchorY, width: cropW, height: cropH }
  const left = Number(item.values.left)
  const top = Number(item.values.top)
  const boxW = Number(item.values.boxW)
  const boxH = Number(item.values.boxH)
  const invalid = left + boxW > 100 || top + boxH > 100
  const safe = { x: width * left / 100, y: height * top / 100, width: width * boxW / 100, height: height * boxH / 100 }
  const retained = intersectionArea(crop, safe) / (safe.width * safe.height) * 100
  return { item, width, height, retained, invalid, crop, safe }
}

export function evaluate(items: Item[], parameters: Parameters): Result {
  const ratio = Number(parameters.outW) / Number(parameters.outH)
  const minimum = Number(parameters.minimum)
  const proofs = items.map(item => preview(item, ratio, Number(parameters.ax) / 100, Number(parameters.ay) / 100))
  const failures = proofs.filter(proof => proof.invalid || proof.retained + 1e-8 < minimum)
  const weakest = [...proofs].sort((a, b) => Number(b.invalid) - Number(a.invalid) || a.retained - b.retained)[0]
  return {
    headline: !proofs.length ? '等待源图资料' : failures.length ? `${failures.length} 张需要重新取景` : '本组源图通过裁幅复核',
    summary: weakest ? `预览 ${weakest.item.name} 的源图和染色裁幅。轮廓线标记主体保护区，超出照片的保护框需要先修正资料。` : '填写源图像素与安全框的相对坐标。',
    metrics: [
      { label: '输出宽高比', value: `${parameters.outW} : ${parameters.outH}`, detail: `锚点 ${parameters.ax}% / ${parameters.ay}%` },
      { label: '检查通过', value: `${proofs.length - failures.length} / ${proofs.length}`, detail: `需要保留至少 ${minimum}%` },
      { label: '最低保护率', value: weakest ? `${Math.min(...proofs.map(proof => proof.retained)).toFixed(1)}%` : '待测', detail: '按面积计算' },
    ],
    findings: proofs.map(proof => ({
      id: proof.item.id, title: proof.item.name,
      detail: `${proof.invalid ? '安全框超出源图 · ' : ''}裁幅 ${Math.round(proof.crop.width)} × ${Math.round(proof.crop.height)} px · 起点 (${Math.round(proof.crop.x)}, ${Math.round(proof.crop.y)})`,
      value: `${proof.retained.toFixed(1)}% 保留`, tone: proof.invalid || proof.retained + 1e-8 < minimum ? 'warn' : 'good',
    })),
    plot: {
      title: '保护框与输出范围', unit: 'px', marks: [], variant: 'matrix',
      layout: weakest ? {
        width: weakest.width, height: weakest.height,
        blocks: [
          { x: 0, y: 0, width: weakest.width, height: weakest.height, tone: 'neutral' },
          { ...weakest.crop, tone: 'good' },
        ],
        paths: [{
          points: [
            [weakest.safe.x, weakest.safe.y],
            [weakest.safe.x + weakest.safe.width, weakest.safe.y],
            [weakest.safe.x + weakest.safe.width, weakest.safe.y + weakest.safe.height],
            [weakest.safe.x, weakest.safe.y + weakest.safe.height],
            [weakest.safe.x, weakest.safe.y],
          ],
          tone: weakest.invalid || weakest.retained + 1e-8 < minimum ? 'warn' : 'neutral',
        }],
      } : undefined,
    },
  }
}

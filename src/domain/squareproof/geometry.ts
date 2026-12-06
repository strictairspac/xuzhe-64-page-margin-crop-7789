/** 方形样片几何演算：最大内接方形裁框、禁拍区交集、校名覆盖率 */
import type { FaceMark, FaceVerdict, NameVerdict, Rect, ViewAssessment, Viewport } from './types'

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

export function intersection(a: Rect, b: Rect): Rect | null {
  if (!intersects(a, b)) return null
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  const right = Math.min(a.x + a.width, b.x + b.width)
  const bottom = Math.min(a.y + a.height, b.y + b.height)
  return { x, y, width: right - x, height: bottom - y }
}

export function area(rect: Rect): number {
  return Math.max(0, rect.width) * Math.max(0, rect.height)
}

export function containsPoint(rect: Rect, px: number, py: number): boolean {
  return px >= rect.x && px <= rect.x + rect.width && py >= rect.y && py <= rect.y + rect.height
}

/** 源图内的最大内接方形边长 */
export function squareSide(sourceWidth: number, sourceHeight: number): number {
  return Math.min(sourceWidth, sourceHeight)
}

/** 由水平锚点百分比（0-100）推导居中最大内接方形裁框 */
export function squareCrop(sourceWidth: number, sourceHeight: number, anchorXPercent: number): Rect {
  const side = squareSide(sourceWidth, sourceHeight)
  const maxX = sourceWidth - side
  const anchor = clamp(anchorXPercent, 0, 100) / 100
  return {
    x: Math.round(maxX * anchor),
    y: Math.round((sourceHeight - side) / 2),
    width: side,
    height: side,
  }
}

function assessFace(face: FaceMark, crop: Rect): FaceVerdict {
  const overlap = intersection(face.rect, crop)
  const inside = overlap !== null && area(overlap) > 0
  const overlapRatio = inside ? area(overlap!) / area(face.rect) : 0
  let block: Rect | null = null
  if (inside && overlap) {
    // 遮罩覆盖整张脸在裁框内的全部交叠像素，保证没有原像素可恢复
    block = { ...overlap }
  }
  return { faceId: face.id, label: face.label, rect: face.rect, inside, overlapRatio, overlap, block }
}

function assessName(nameRect: Rect, crop: Rect): NameVerdict {
  const retained = intersection(nameRect, crop)
  const retainedArea = retained ? area(retained) : 0
  const retainedRatio = area(nameRect) > 0 ? retainedArea / area(nameRect) : 0
  return { retainedRatio, complete: retainedRatio >= 1 - 1e-9 }
}

/** 评估一个取景位：每个禁拍区是裁净还是入画需遮罩，校名是否完整 */
export function assessViewport(
  viewport: Viewport,
  sourceWidth: number,
  sourceHeight: number,
  faces: FaceMark[],
  nameRect: Rect,
): ViewAssessment {
  const crop = squareCrop(sourceWidth, sourceHeight, viewport.anchorXPercent)
  const faceVerdicts = faces.map(face => assessFace(face, crop))
  const name = assessName(nameRect, crop)
  const travel = sourceWidth - crop.width
  return {
    id: viewport.id,
    name: viewport.name,
    crop,
    anchorXPercent: travel > 0 ? (crop.x / travel) * 100 : 0,
    approved: viewport.approved,
    faces: faceVerdicts,
    nameVerdict: name,
    blockCount: faceVerdicts.filter(verdict => verdict.inside).length,
    croppedOutCount: faceVerdicts.filter(verdict => !verdict.inside).length,
  }
}

/** 把源图坐标矩形换算到方形产物坐标 */
export function toOutputRect(rect: Rect, crop: Rect): Rect {
  return {
    x: Math.round(rect.x - crop.x),
    y: Math.round(rect.y - crop.y),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  }
}

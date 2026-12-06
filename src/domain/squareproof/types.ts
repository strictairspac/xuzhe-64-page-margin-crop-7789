/** 方形团照样片工作台 · 领域类型 */

/** 以源图像素为单位的矩形 */
export type Rect = { x: number; y: number; width: number; height: number }

/** 摄影师圈出的“不能露脸”路人区域（禁拍区） */
export type FaceMark = {
  id: string
  /** 源图像素坐标 */
  rect: Rect
  label: string
  /** 圈入时适用的遮脸规则版本 */
  ruleVersion: number
}

/** 客户认可的取景位标识：甲=裁净路人但切掉校名，乙=留全校名但路人入画 */
export type ViewId = 'alpha' | 'beta'

/** 取景位（最大内接方形裁框，由水平锚点百分比定位） */
export type Viewport = {
  id: ViewId
  name: string
  /** 水平锚点百分比 0-100：0 表示裁框靠左，100 表示靠右 */
  anchorXPercent: number
  /** 取景位认可状态 */
  approved: boolean
}

/** 单个禁拍区相对某个裁框的处置结论 */
export type FaceVerdict = {
  faceId: string
  label: string
  rect: Rect
  /** 与裁框是否有正面积交集（整脸或部分入画） */
  inside: boolean
  /** 交叠面积占整张脸的比例，0-1 */
  overlapRatio: number
  /** 交叠区域（源图像素）；无交集时为 null */
  overlap: Rect | null
  /** 入画后需要绘制的不透明遮罩矩形（源图像素） */
  block: Rect | null
}

/** 校名保护框相对某个裁框的保留结论 */
export type NameVerdict = {
  /** 校名面积被裁框保留的比例，0-1 */
  retainedRatio: number
  /** 是否完整保留（全部面积在裁框内） */
  complete: boolean
}

/** 取景位演算结论 */
export type ViewAssessment = {
  id: ViewId
  name: string
  crop: Rect
  anchorXPercent: number
  approved: boolean
  faces: FaceVerdict[]
  nameVerdict: NameVerdict
  /** 入画、必须被遮罩覆盖的禁拍区数量 */
  blockCount: number
  /** 被裁框完全排除的禁拍区数量 */
  croppedOutCount: number
}

/** 预览快照 */
export type PreviewSnapshot = {
  id: string
  viewId: ViewId
  ruleVersion: number
  faceIds: string[]
  at: string
  /** 已烘焙遮罩的安全预览 dataURL，不含任何禁拍区原像素 */
  dataUrl: string
  assessment: ViewAssessment
}

export type ExportPhase = 'idle' | 'rendering' | 'interrupted' | 'verifying' | 'done' | 'rejected'

/** 出图任务（含中断/恢复状态机） */
export type ExportJob = {
  id: string
  viewId: ViewId
  /** 启动出图时的遮脸规则版本 */
  ruleVersion: number
  /** 启动出图时已圈入的禁拍区 id 清单（恢复核对用） */
  faceIds: string[]
  phase: ExportPhase
  startedAt: string
  updatedAt: string
  /** 阻断原因（规则更新 / 恢复核对发现新圈的人 / 像素核验失败） */
  holdReason: string
  /** 最终产物下载地址（仅内存，刷新即失效） */
  downloadUrl: string
  fileName: string
  /** 随图交接凭证（只含几何与核验结论，不含禁拍区原像素） */
  manifest: ProofManifest | null
}

export type ManifestBlock = { faceId: string; label: string; rect: Rect }

export type ProofManifest = {
  jobId: string
  exportedAt: string
  sourceWidth: number
  sourceHeight: number
  viewId: ViewId
  viewName: string
  crop: Rect
  outputSize: number
  ruleVersion: number
  /** 规则说明：导出为单层无元数据栅格，遮罩已烘焙，底图与产物均无法找回禁拍区原像素 */
  redactionGuarantee: string
  blocks: ManifestBlock[]
  schoolNameComplete: boolean
  /** 像素核验：所有遮罩矩形在产物中均为不透明、且不含源图像素 */
  pixelAudit: { checkedBlocks: number; opaque: boolean; noSourcePixels: boolean; passed: boolean }
}

export type AuditEvent = {
  id: string
  at: string
  level: 'info' | 'warn' | 'block'
  message: string
}

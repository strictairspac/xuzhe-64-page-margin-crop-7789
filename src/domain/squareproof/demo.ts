/** 演示团照：在离屏画布生成一张确定性原图，并给出禁拍区与校名框（源图像素坐标） */
import type { Rect } from './types'

export const DEMO_WIDTH = 1000
export const DEMO_HEIGHT = 650

export type DemoScene = {
  source: HTMLCanvasElement
  nameRect: Rect
  bystanders: { rect: Rect; label: string }[]
  /** 规则更新后才会出现的新路人（点击“追加圈人”时圈入） */
  lateBystander: { rect: Rect; label: string }
}

function person(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, shirt: string, skin: string) {
  ctx.fillStyle = shirt
  ctx.fillRect(x, y + h * 0.42, w, h * 0.58)
  ctx.fillStyle = skin
  ctx.beginPath()
  ctx.arc(x + w / 2, y + h * 0.22, w * 0.2, 0, Math.PI * 2)
  ctx.fill()
}

/** 生成演示原图。返回的 canvas 仅存在于内存，不写入持久化存储。 */
export function buildDemoScene(): DemoScene {
  const canvas = document.createElement('canvas')
  canvas.width = DEMO_WIDTH
  canvas.height = DEMO_HEIGHT
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!

  // 校园背景
  const sky = ctx.createLinearGradient(0, 0, 0, DEMO_HEIGHT)
  sky.addColorStop(0, '#dfe7ee')
  sky.addColorStop(1, '#eef1ea')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, DEMO_WIDTH, DEMO_HEIGHT)
  ctx.fillStyle = '#c9b8a4'
  ctx.fillRect(0, 380, DEMO_WIDTH, 270)
  ctx.fillStyle = '#b7a18a'
  ctx.fillRect(60, 120, 880, 300)
  ctx.fillStyle = '#8f7a63'
  for (let i = 0; i < 8; i++) ctx.fillRect(110 + i * 105, 170, 48, 90)

  // 校名石匾（位于画面左侧）
  const nameRect: Rect = { x: 40, y: 250, width: 190, height: 70 }
  ctx.fillStyle = '#7c3f32'
  ctx.fillRect(nameRect.x, nameRect.y, nameRect.width, nameRect.height)
  ctx.strokeStyle = '#e7d9b8'
  ctx.lineWidth = 4
  ctx.strokeRect(nameRect.x + 6, nameRect.y + 6, nameRect.width - 12, nameRect.height - 12)
  ctx.fillStyle = '#f4ead2'
  ctx.font = '600 34px "PingFang SC", "Microsoft YaHei", sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillText('启明中学', nameRect.x + 22, nameRect.y + nameRect.height / 2 + 2)

  // 已获授权的合影团员（中右区域，不属于禁拍区）
  const shirts = ['#3f6d8e', '#557a52', '#8e6a3f', '#6d4f7a', '#4f7a72']
  for (let i = 0; i < 6; i++) {
    person(ctx, 380 + i * 92, 330, 70, 180, shirts[i % shirts.length], '#e8c4a5')
  }

  // 不能露脸的路人（左侧，与校名同侧）
  const bystanders = [
    { rect: { x: 52, y: 360, width: 58, height: 150 }, label: '路人甲' },
    { rect: { x: 138, y: 372, width: 56, height: 142 }, label: '路人乙' },
    { rect: { x: 224, y: 356, width: 60, height: 156 }, label: '路人丙' },
  ]
  bystanders.forEach((item, index) => {
    const r = item.rect
    person(ctx, r.x, r.y, r.width, r.height, ['#7a7a7a', '#85603f', '#5d6b7d'][index], '#d9b48f')
  })

  // 规则更新后新入镜的路人（横跨两个取景位）
  const lateBystander = { rect: { x: 300, y: 300, width: 62, height: 170 }, label: '路人丁·新增' }
  person(ctx, lateBystander.rect.x, lateBystander.rect.y, lateBystander.rect.width, lateBystander.rect.height, '#6f5b52', '#d3ad86')

  return { source: canvas, nameRect, bystanders, lateBystander }
}

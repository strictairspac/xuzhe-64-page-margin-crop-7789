<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import type { Drawable } from '../../domain/squareproof/render'
import type { FaceMark, Rect } from '../../domain/squareproof/types'

const props = defineProps<{
  source: Drawable
  width: number
  height: number
  faces: FaceMark[]
  ruleVersion: number
  nameRect: Rect
  crop: Rect | null
}>()
const emit = defineEmits<{ (event: 'mark', rect: Rect): void }>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const drag = ref<{ x0: number; y0: number; x1: number; y1: number } | null>(null)

function redraw() {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(props.source, 0, 0, canvas.width, canvas.height)

  // 校名保护框
  ctx.strokeStyle = '#2f7d4f'
  ctx.lineWidth = 3
  ctx.setLineDash([10, 6])
  ctx.strokeRect(props.nameRect.x, props.nameRect.y, props.nameRect.width, props.nameRect.height)
  ctx.setLineDash([])
  ctx.fillStyle = 'rgba(47,125,79,.92)'
  ctx.font = '600 18px "PingFang SC", sans-serif'
  ctx.fillText('校名保护框', props.nameRect.x, props.nameRect.y - 8)

  // 已圈禁拍区
  props.faces.forEach((face, index) => {
    const r = face.rect
    ctx.fillStyle = 'rgba(178, 62, 52, .16)'
    ctx.fillRect(r.x, r.y, r.width, r.height)
    ctx.strokeStyle = '#b23e34'
    ctx.lineWidth = 3
    ctx.strokeRect(r.x, r.y, r.width, r.height)
    ctx.fillStyle = '#b23e34'
    ctx.font = '600 15px "PingFang SC", sans-serif'
    ctx.fillText(`${index + 1}. ${face.label}`, r.x, Math.max(16, r.y - 6))
  })

  // 当前选中构图的方形裁框
  if (props.crop) {
    ctx.strokeStyle = '#1f5fa8'
    ctx.lineWidth = 4
    ctx.strokeRect(props.crop.x, props.crop.y, props.crop.width, props.crop.height)
    ctx.fillStyle = '#1f5fa8'
    ctx.font = '600 16px "PingFang SC", sans-serif'
    ctx.fillText('方形裁框', props.crop.x + 8, props.crop.y + 22)
  }

  // 正在拖拽的新选区
  if (drag.value) {
    const d = drag.value
    const x = Math.min(d.x0, d.x1)
    const y = Math.min(d.y0, d.y1)
    ctx.strokeStyle = '#e08a2b'
    ctx.lineWidth = 2
    ctx.setLineDash([6, 4])
    ctx.strokeRect(x, y, Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0))
    ctx.setLineDash([])
  }
}

function eventPoint(event: MouseEvent) {
  const canvas = canvasRef.value!
  const scaleX = props.width / canvas.clientWidth
  const scaleY = props.height / canvas.clientHeight
  const rect = canvas.getBoundingClientRect()
  return {
    x: Math.round((event.clientX - rect.left) * scaleX),
    y: Math.round((event.clientY - rect.top) * scaleY),
  }
}

function start(event: MouseEvent) {
  const p = eventPoint(event)
  drag.value = { x0: p.x, y0: p.y, x1: p.x, y1: p.y }
}
function move(event: MouseEvent) {
  if (!drag.value) return
  const p = eventPoint(event)
  drag.value.x1 = p.x
  drag.value.y1 = p.y
  redraw()
}
function end() {
  if (!drag.value) return
  const d = drag.value
  const rect: Rect = {
    x: Math.max(0, Math.min(d.x0, d.x1)),
    y: Math.max(0, Math.min(d.y0, d.y1)),
    width: Math.abs(d.x1 - d.x0),
    height: Math.abs(d.y1 - d.y0),
  }
  drag.value = null
  if (rect.width >= 12 && rect.height >= 12) emit('mark', rect)
  else redraw()
}

onMounted(redraw)
watch(() => [props.faces, props.crop, props.ruleVersion], redraw, { deep: true })
</script>

<template>
  <canvas
    ref="canvasRef"
    class="source-canvas"
    :width="width"
    :height="height"
    @mousedown="start"
    @mousemove="move"
    @mouseup="end"
    @mouseleave="end"
  ></canvas>
</template>

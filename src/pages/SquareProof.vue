<script setup lang="ts">
import { computed, ref } from 'vue'
import SectionHead from '../components/SectionHead.vue'
import SourceCanvas from '../components/squareproof/SourceCanvas.vue'
import ViewportPanel from '../components/squareproof/ViewportPanel.vue'
import { useSquareProof } from '../domain/squareproof/store'
import { buildDemoScene, DEMO_HEIGHT, DEMO_WIDTH } from '../domain/squareproof/demo'
import type { FaceMark, Rect } from '../domain/squareproof/types'

const proof = useSquareProof()
const busy = ref(false)
const feedback = ref('')
const lateAdded = ref(false)
const uploadRef = ref<HTMLInputElement | null>(null)

const loaded = computed(() => proof.state.sourceWidth > 0)
const currentAssessment = computed(() => proof.assessment)
const currentPreview = computed(() => proof.state.preview)
const job = computed(() => proof.state.job)

function loadDemo() {
  const scene = buildDemoScene()
  const faces: FaceMark[] = scene.bystanders.map((item, index) => ({
    id: crypto.randomUUID(),
    rect: { ...item.rect },
    label: item.label,
    ruleVersion: 1,
  }))
  proof.loadSource(scene.source, DEMO_WIDTH, DEMO_HEIGHT, { ...scene.nameRect }, faces, '演示团照（启明中学合照）')
  lateAdded.value = false
  feedback.value = ''
}

function onUpload(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.onload = () => {
    const maxW = 1000
    const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1
    const width = Math.round(img.naturalWidth * scale)
    const height = Math.round(img.naturalHeight * scale)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d')!.drawImage(img, 0, 0, width, height)
    URL.revokeObjectURL(url)
    // 上传原图默认给出居中校名框占位，摄影师可按实际画面调整圈选
    const nameRect: Rect = { x: Math.round(width * 0.04), y: Math.round(height * 0.36), width: Math.round(width * 0.2), height: Math.round(height * 0.1) }
    proof.loadSource(canvas, width, height, nameRect, [], `上传原图 · ${file.name}`)
  }
  img.src = url
  ;(event.target as HTMLInputElement).value = ''
}

function onMark(rect: Rect) {
  proof.addFace(rect, `手动圈选 ${proof.state.faces.length + 1}`)
  feedback.value = '已圈入新的禁拍区：遮脸规则版本 +1，旧预览与在途出图立即失效。'
}

function addLateBystander() {
  if (lateAdded.value) return
  const scene = buildDemoScene()
  const rect = { ...scene.lateBystander.rect }
  proof.addFace(rect, scene.lateBystander.label)
  lateAdded.value = true
  feedback.value = '模拟规则更新：新路人入镜并被圈入，规则版本 +1，出图暂停。'
}

function recompute() {
  feedback.value = proof.recomputePreview() || '预览已按最新遮脸规则重算，可核对构图与牺牲项。'
}

function startExport() {
  feedback.value = proof.startExport() || '出图任务已启动，可模拟中断后再恢复。'
}

function interrupt() {
  proof.interruptExport()
  feedback.value = '出图已中断，恢复时会重新核对是否漏掉新圈的人。'
}

async function resume() {
  busy.value = true
  try {
    feedback.value = (await proof.resumeExport()) || '恢复完成：核对通过，像素核验通过，样片已导出。'
  } finally {
    busy.value = false
  }
}

const previewBlocked = computed(() => !proof.state.previewFresh)
const canStartExport = computed(() => {
  if (previewBlocked.value) return false
  const phase = job.value?.phase
  return !phase || phase === 'done' || phase === 'rejected'
})
const canInterrupt = computed(() => !!job.value && ['rendering', 'verifying'].includes(job.value.phase))
const canResume = computed(() => job.value?.phase === 'interrupted' && !busy.value)
const phaseLabel: Record<string, string> = {
  idle: '未开始', rendering: '渲染中', interrupted: '已中断 · 待恢复',
  verifying: '核验中', done: '已导出', rejected: '已阻断',
}
</script>

<template>
  <main>
    <SectionHead title="方形团照样片" hint="摄影师圈出不能露脸的路人；在客户认可的两个取景位间选择，预览交代牺牲项；导出保证禁拍区原像素不可恢复。">
      <div class="head-actions">
        <AppButton secondary @click="loadDemo">载入演示团照</AppButton>
        <AppButton secondary @click="uploadRef?.click()">摄影师上传原图</AppButton>
        <input ref="uploadRef" type="file" accept="image/*" hidden @change="onUpload" />
      </div>
    </SectionHead>

    <section v-if="!loaded" class="panel empty-stage">
      <h2>还没有原图</h2>
      <p>载入内置演示团照，或由摄影师上传原图。原图只保存在浏览器内存，刷新即清除，不写入本地存储。</p>
      <div class="actions">
        <AppButton primary @click="loadDemo">载入演示团照</AppButton>
        <AppButton secondary @click="uploadRef?.click()">上传原图</AppButton>
      </div>
    </section>

    <template v-else>
      <div class="proof-rulebar panel">
        <div>
          <h2>遮脸规则 <span class="rule-version">v{{ proof.state.ruleVersion }}</span></h2>
          <p>规则每次更新（圈入/移除禁拍区、切换取景位）都会使旧预览失效，重算前暂停出图。</p>
        </div>
        <div class="actions">
          <AppButton secondary :disabled="lateAdded" @click="addLateBystander">模拟规则更新：追加圈人</AppButton>
        </div>
      </div>

      <div class="proof-grid">
        <section class="panel">
          <h2>源图与禁拍区</h2>
          <p class="muted small">红框＝不能露脸的路人；绿框＝校名保护；蓝框＝当前方形裁框。在画面上拖拽可追加圈人。</p>
          <div class="canvas-wrap">
            <SourceCanvas
              :source="proof.source!"
              :width="proof.state.sourceWidth"
              :height="proof.state.sourceHeight"
              :faces="proof.state.faces"
              :rule-version="proof.state.ruleVersion"
              :name-rect="proof.state.nameRect"
              :crop="currentAssessment?.crop ?? null"
              @mark="onMark"
            />
          </div>
          <ul class="mark-list">
            <li v-for="(face, index) in proof.state.faces" :key="face.id">
              <span>{{ index + 1 }}. {{ face.label }}</span>
              <small>规则 v{{ face.ruleVersion }} · {{ face.rect.width }}×{{ face.rect.height }}px</small>
              <AppButton class="small-button" secondary @click="proof.removeFace(face.id)">移除</AppButton>
            </li>
            <li v-if="!proof.state.faces.length" class="muted">暂无禁拍区，拖拽画面或使用“追加圈人”。</li>
          </ul>
        </section>

        <section class="panel">
          <h2>客户认可的取景位</h2>
          <div class="view-switch">
            <AppButton
              v-for="item in proof.state.viewports"
              :key="item.id"
              :primary="proof.state.selectedView === item.id"
              :secondary="proof.state.selectedView !== item.id"
              @click="proof.selectView(item.id)"
            >{{ item.name }}</AppButton>
          </div>
          <ViewportPanel :assessments="proof.assessments" :selected="proof.state.selectedView" />

          <div class="preview-box" :class="{ stale: previewBlocked }">
            <header>
              <h3>工作台预览</h3>
              <StatusPill :tone="previewBlocked ? 'warn' : 'good'">
                {{ previewBlocked ? '已失效 · 禁止出图' : `有效 · 规则 v${proof.state.ruleVersion}` }}
              </StatusPill>
            </header>
            <div v-if="currentPreview" class="preview-frame">
              <img :src="currentPreview.dataUrl" alt="已烘焙遮罩的方形样片预览" />
            </div>
            <div v-else class="preview-placeholder">
              <p>旧预览已失效或尚未生成。重算后才能出图。</p>
            </div>
            <AppButton primary @click="recompute">
              {{ currentPreview ? '按最新规则重算预览' : '生成预览' }}
            </AppButton>
            <p v-if="currentAssessment" class="sacrifice-note">
              当前构图（{{ currentAssessment.name }}）：
              <template v-if="currentAssessment.id === 'alpha'">
                路人全部裁净、零遮罩，但校名仅保留 {{ (currentAssessment.nameVerdict.retainedRatio * 100).toFixed(1) }}%。
              </template>
              <template v-else>
                校名 100% 完整，但 {{ currentAssessment.blockCount }} 名路人入画，需 {{ currentAssessment.blockCount }} 处色块遮脸。
              </template>
            </p>
          </div>
        </section>
      </div>

      <section class="panel export-panel">
        <h2>出图与恢复核对</h2>
        <div class="export-controls">
          <AppButton primary :disabled="!canStartExport" @click="startExport">启动出图</AppButton>
          <AppButton secondary :disabled="!canInterrupt" @click="interrupt">模拟中断</AppButton>
          <AppButton secondary :disabled="!canResume" @click="resume">恢复并重新核对</AppButton>
          <AppButton secondary :disabled="!job" @click="proof.dismissJob()">清除任务</AppButton>
        </div>
        <p v-if="previewBlocked" class="export-hold" role="alert">
          遮脸规则已更新或取景位已切换：旧预览失效，出图暂停，请先重算预览。
        </p>

        <table v-if="job" class="job-table">
          <tbody>
            <tr><th>任务状态</th><td>{{ phaseLabel[job.phase] ?? job.phase }}</td></tr>
            <tr><th>规则版本</th><td>任务基于 v{{ job.ruleVersion }} · 当前 v{{ proof.state.ruleVersion }}</td></tr>
            <tr><th>取景位</th><td>{{ job.viewId === 'alpha' ? '甲 · 裁净路人' : '乙 · 留全校名' }}</td></tr>
            <tr v-if="job.holdReason"><th>阻断/暂停原因</th><td class="warn-text">{{ job.holdReason }}</td></tr>
            <tr v-if="job.manifest">
              <th>像素核验</th>
              <td>
                遮罩区 {{ job.manifest.pixelAudit.checkedBlocks }} 处 ·
                全不透明 {{ job.manifest.pixelAudit.opaque ? '是' : '否' }} ·
                无源图原像素 {{ job.manifest.pixelAudit.noSourcePixels ? '是' : '否' }} ·
                <strong>{{ job.manifest.pixelAudit.passed ? '通过' : '未通过' }}</strong>
              </td>
            </tr>
          </tbody>
        </table>

        <div v-if="job?.phase === 'done' && job.downloadUrl" class="download-box">
          <img :src="job.downloadUrl" class="proof-thumb" alt="导出的方形样片" />
          <div>
            <p>导出文件为单层无元数据 PNG；遮罩已烘焙，裁框外源像素从未进入产物，底图与导出图都无法找回禁拍区原像素。</p>
            <div class="actions">
              <a :href="job.downloadUrl" :download="job.fileName"><AppButton primary>下载方形样片 PNG</AppButton></a>
              <AppButton secondary @click="proof.downloadManifest()">下载交接凭证 JSON</AppButton>
            </div>
          </div>
        </div>
      </section>

      <section class="panel event-panel">
        <h2>审计事件</h2>
        <ul class="event-list">
          <li v-for="event in proof.state.events" :key="event.id" :class="event.level">
            <span class="event-time">{{ new Date(event.at).toLocaleTimeString('zh-CN') }}</span>
            <span>{{ event.message }}</span>
          </li>
        </ul>
      </section>

      <p v-if="feedback" class="feedback" role="alert">{{ feedback }}</p>
    </template>
  </main>
</template>

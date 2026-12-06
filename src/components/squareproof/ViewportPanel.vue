<script setup lang="ts">
import type { ViewAssessment } from '../../domain/squareproof/types'

defineProps<{ assessments: ViewAssessment[]; selected: string }>()

function percent(value: number) {
  return `${(value * 100).toFixed(1)}%`
}
</script>

<template>
  <div class="viewport-grid">
    <article
      v-for="item in assessments"
      :key="item.id"
      class="viewport-card"
      :class="{ active: item.id === selected }"
    >
      <header>
        <h3>{{ item.name }}</h3>
        <StatusPill tone="good">客户已认可</StatusPill>
      </header>
      <dl class="kv">
        <dt>方形裁框</dt>
        <dd>{{ item.crop.width }} × {{ item.crop.height }} px · 锚点 {{ item.anchorXPercent.toFixed(1) }}%</dd>
        <dt>路人处置</dt>
        <dd>
          <StatusPill :tone="item.blockCount ? 'warn' : 'good'">
            {{ item.croppedOutCount }} 人裁净 · {{ item.blockCount }} 人入画需遮罩
          </StatusPill>
        </dd>
        <dt>校名保留</dt>
        <dd>
          <StatusPill :tone="item.nameVerdict.complete ? 'good' : 'warn'">
            {{ percent(item.nameVerdict.retainedRatio) }}{{ item.nameVerdict.complete ? ' · 完整' : ' · 被裁切' }}
          </StatusPill>
        </dd>
      </dl>
      <p class="sacrifice">
        <template v-if="item.id === 'alpha'">
          牺牲：切到校名（仅保留 {{ percent(item.nameVerdict.retainedRatio) }}），换取全部路人被裁框排除、零色块遮脸。
        </template>
        <template v-else>
          牺牲：{{ item.blockCount }} 名路人的脸全部入画，必须用 {{ item.blockCount }} 处不透明色块遮脸，换取校名完整。
        </template>
      </p>
      <ul class="face-list">
        <li v-for="face in item.faces" :key="face.faceId" :class="{ out: !face.inside }">
          <span>{{ face.label }}</span>
          <small v-if="face.inside">入画 · 遮罩覆盖 {{ percent(face.overlapRatio) }} 脸</small>
          <small v-else>裁框外 · 无需遮罩</small>
        </li>
      </ul>
    </article>
  </div>
</template>

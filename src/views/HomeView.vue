<template>
  <div class="page home-page">
    <header class="page-header">
      <h1>今日学习</h1>
      <div class="streak-chip"><Flame :size="18" fill="currentColor" />连续 {{ dashboard.streak }} 天</div>
      <div class="search-box">
        <Search :size="18" />
        <input v-model="query" aria-label="搜索单词" placeholder="搜索单词、释义或例句" @input="scheduleSearch" />
        <button v-if="query" class="icon-btn compact" title="清空搜索" @click="clearSearch"><X :size="16" /></button>
      </div>
    </header>

    <section v-if="query" class="search-results">
      <div class="section-heading"><div><h2>搜索结果</h2><p>{{ searching ? '正在搜索...' : `找到 ${results.length} 条记录` }}</p></div></div>
      <div v-if="results.length" class="word-table">
        <button v-for="item in results" :key="item.id" class="word-row" @click="openWord(item.id)">
          <span class="word-main"><b>{{ item.word }}</b><small>{{ item.phonetic || item.vocabulary_name }}</small></span>
          <span class="definition-preview">{{ item.definition[0] }}</span>
          <span class="status-chip" :class="item.status">{{ statusLabel(item.status) }}</span>
          <ChevronRight :size="18" />
        </button>
      </div>
      <EmptyState v-else-if="!searching" :icon="SearchX" title="没有匹配的单词" description="尝试输入词根、中文释义或更短的关键词" />
    </section>

    <template v-else>
      <section class="today-band">
        <div class="today-copy">
          <h2>{{ planHeading }}</h2>
          <p>{{ planDescription }}</p><p v-if="settings.values.adaptivePlan && planPreview" class="goal-line">{{ planPreview.reason }}</p>
          <p v-if="goalActive" class="goal-line">
            目标截止 {{ goalDeadlineText }} · 剩余 {{ goalPlan.daysLeft }} 天 · 今日建议 {{ goalPlan.quota }} 个新词
            <b v-if="!goalPlan.feasible">按每日上限无法按期完成，建议延长截止日期</b>
          </p>
          <small v-if="plannedNew + plannedReview" class="estimate">预计 {{ Math.ceil((plannedNew * 20 + plannedReview * 12) / 60) }} 分钟</small>
          <button v-if="dashboard.activeVocabularyCount" class="primary-btn large" @click="start('choice')">开始学习 <ArrowRight :size="19" /></button>
          <button v-else class="primary-btn large" @click="router.push('/vocab')"><LibraryBig :size="19" />管理词库</button>
        </div>
      </section>
      <div class="week-row" aria-label="最近七天学习记录">
        <div v-for="day in week" :key="day.date" :class="{ studied: day.done }" :aria-label="day.date + (day.done ? ' 已学习' : ' 未学习')">
          <span><Check v-if="day.done" :size="16" /> <template v-else>{{ day.number }}</template></span>{{ day.label }}
        </div>
      </div>

      <section class="metric-strip">
        <div><BookMarked :size="20" /><span><b>{{ dashboard.learned }}</b>累计已学</span></div>
        <div><BadgeCheck :size="20" /><span><b>{{ dashboard.mastered }}</b>已经掌握</span></div>
        <div><Flame :size="20" /><span><b>{{ dashboard.streak }} 天</b>连续学习</span></div>
        <div><Clock3 :size="20" /><span><b>{{ formatMinutes(dashboard.weekTime) }}</b>本周时长</span></div>
      </section>

      <section>
        <div class="section-heading"><h2>快捷练习</h2><small v-if="dashboard.todayTotal">今日已答 {{ dashboard.todayTotal }} · 正确率 {{ todayAccuracy }}%</small></div>
        <div class="mode-grid">
          <button v-for="mode in modes" :key="mode.id" class="mode-card" :class="mode.id" :title="mode.description" @click="start(mode.id)">
            <span class="mode-icon" :class="mode.id"><component :is="mode.icon" :size="23" /></span>
            <span><b>{{ mode.name }}</b><small>{{ mode.description }}</small></span>
          </button>
        </div>
      </section>

      <section>
        <div class="section-heading">
          <div><h2>收藏词汇</h2><p>快速回到需要重点关注的单词</p></div>
          <RouterLink class="text-btn" to="/tags">管理标签</RouterLink>
          <button v-if="favorites.length" class="text-btn" @click="reviewFavorites">专项复习 <ArrowRight :size="16" /></button>
        </div>
        <div v-if="favorites.length" class="favorite-list">
          <button v-for="item in favorites.slice(0, 6)" :key="item.id" @click="openWord(item.id)">
            <b>{{ item.word }}</b><span>{{ item.definition[0] }}</span><Star :size="16" fill="currentColor" />
          </button>
        </div>
        <EmptyState v-else :icon="Star" title="还没有收藏单词" description="在学习卡片或搜索结果中点击收藏，之后会显示在这里" />
      </section>
    </template>

    <WordDrawer :open="drawerOpen" :word-id="selectedWord" @close="drawerOpen = false" @updated="loadFavorites" />
  </div>
</template>

<script setup>
import { computed, onActivated, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowRight, BadgeCheck, BookMarked, ChevronRight, ClipboardCheck, Clock3, Flame, Keyboard, Layers3, LibraryBig, Play, RefreshCw, Search, SearchX, Shuffle, Star, X } from 'lucide-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import WordDrawer from '@/components/WordDrawer.vue'
import { api } from '@/services/api.js'
import { addLocalDays, localDateKey } from '@/backend/date-utils.cjs'
import { Check } from 'lucide-vue-next'
import { planDailyNewQuota } from '@/backend/study-goal.cjs'
import { useSettingsStore } from '@/stores/settings.js'
import { useToast } from '@/composables/useToast.js'

const emit = defineEmits(['dashboard'])
const router = useRouter()
const settings = useSettingsStore()
const toast = useToast()
const dashboard = ref({ due: 0, newCount: 0, learned: 0, mastered: 0, vocabularyCount: 0, activeVocabularyCount: 0, streak: 0, weekTime: 0, todayTotal: 0, todayCorrect: 0 })
const favorites = ref([])
const planPreview = ref(null)
const query = ref('')
const results = ref([])
const searching = ref(false)
const selectedWord = ref(null)
const drawerOpen = ref(false)
let searchTimer
let searchRequest = 0

const week = computed(() => {
  const now = new Date()
  return Array.from({ length: 7 }, (_, index) => {
    const date = addLocalDays(now, index - 6)
    const day = new Date(`${date}T12:00:00`)
    return { date, number: day.getDate(), label: index === 6 ? '今天' : '周' + '日一二三四五六'[day.getDay()], done: dashboard.value.studyDates?.includes(date) }
  })
})
const todayAccuracy = computed(() => dashboard.value.todayTotal ? Math.round(dashboard.value.todayCorrect / dashboard.value.todayTotal * 100) : 0)
const goalPlan = computed(() => planDailyNewQuota({
  remainingWords: dashboard.value.newCount,
  deadlineKey: settings.values.goalDeadline || null,
  todayKey: localDateKey(),
  baseLimit: Math.min(dashboard.value.newCount, settings.values.dailyNewLimit)
}))
const goalActive = computed(() => Boolean(settings.values.goalDeadline) && dashboard.value.newCount > 0)
const plannedNew = computed(() => planPreview.value?.newCount ?? Math.min(dashboard.value.newCount, settings.values.dailyNewLimit))
const goalDeadlineText = computed(() => settings.values.goalDeadline
  ? new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' }).format(new Date(`${settings.values.goalDeadline}T00:00:00`))
  : '')
const plannedReview = computed(() => planPreview.value?.reviewCount ?? dashboard.value.due)
const planHeading = computed(() => {
  if (!dashboard.value.vocabularyCount) return '添加词库，开始第一组学习'
  if (!dashboard.value.activeVocabularyCount) return '启用词库后即可开始学习'
  if (plannedReview.value || plannedNew.value) return '今日计划'
  return '今日计划已完成'
})
const planDescription = computed(() => dashboard.value.activeVocabularyCount
  ? `新词 ${plannedNew.value}   ·   复习 ${plannedReview.value}`
  : dashboard.value.vocabularyCount ? '已添加的词库目前都已停用' : '可启用内置词库或导入自己的词汇表')
const modes = [
  { id: 'flashcard', name: '卡片记忆', description: '翻转卡片后进行 0–5 自评', icon: Layers3 },
  { id: 'spelling', name: '拼写练习', description: '根据释义输入英文单词', icon: Keyboard },
  { id: 'choice', name: '选择题', description: '从四个释义中辨认答案', icon: BadgeCheck },
  { id: 'mixed', name: '混合模式', description: '复习词三种题型交替出现', icon: Shuffle },
  { id: 'test', name: '词汇测试', description: '20 题拼写与选择测验，生成成绩报告', icon: ClipboardCheck },
  { id: 'consolidate', name: '巩固复习', description: '容易忘的词优先巩固，答题后重置记忆曲线', icon: RefreshCw }
]

async function load() {
  try {
    const [summary, saved, preview] = await Promise.all([api.dashboard(), api.favorites(), api.getPlanPreview({ ...settings.values })])
    planPreview.value = preview
    dashboard.value = summary
    favorites.value = saved
    emit('dashboard', summary)
  } catch (error) { toast.error(error.message) }
}
async function loadFavorites() { favorites.value = await api.favorites() }
function start(mode) {
  if (mode === 'consolidate') { router.push({ name: 'study', query: { source: 'consolidate', mode: 'mixed', start: '1' } }); return }
  router.push({ name: 'study', query: { mode, start: '1' } })
}
function reviewFavorites() { router.push({ name: 'study', query: { mode: 'mixed', source: 'favorites', start: '1' } }) }
function openWord(id) { selectedWord.value = id; drawerOpen.value = true }
function statusLabel(status) { return ({ new: '新词', learning: '学习中', review: '复习中', mastered: '已掌握' })[status] || '新词' }
function formatMinutes(seconds) { const minutes = Math.round((seconds || 0) / 60); return minutes < 60 ? `${minutes} 分钟` : `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分` }
function scheduleSearch() {
  clearTimeout(searchTimer)
  const request = ++searchRequest
  const keyword = query.value.trim()
  results.value = []
  searching.value = Boolean(keyword)
  if (!keyword) return
  searchTimer = window.setTimeout(async () => {
    try {
      const matches = await api.searchWords(keyword)
      if (request === searchRequest) results.value = matches
    } catch (error) {
      if (request === searchRequest) toast.error(error.message)
    } finally {
      if (request === searchRequest) searching.value = false
    }
  }, 180)
}
function clearSearch() { query.value = ''; scheduleSearch() }
watch(() => [settings.loaded, settings.values.adaptivePlan, settings.values.dailyNewLimit, settings.values.goalDeadline], load)
onMounted(load)
onActivated(load)
</script>

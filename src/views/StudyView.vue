<template>
  <div class="study-page" :class="{ 'study-setup-state': !immersive }">
    <header class="study-header">
      <button class="icon-btn" :title="sessionActive ? '暂停并返回' : '返回今日学习'" @click="handleBack"><ArrowLeft :size="21" /></button>
      <div class="study-progress-wrap">
        <div class="study-progress-meta"><span>{{ sessionActive ? `${currentIndex + 1} / ${words.length}` : '学习模式' }}</span><span>{{ progress }}%</span></div>
        <div class="progress-track"><span :style="{ width: `${progress}%` }"></span></div>
      </div>
      <div class="study-tools">
        <button class="icon-btn" title="暂停 (Esc)" :disabled="!sessionActive || submitting" @click="pauseStudy"><Pause :size="20" /></button>
        <button class="icon-btn" title="打开单词详情" :disabled="!currentWord" @click="drawerOpen = true"><PanelRightOpen :size="20" /></button>
      </div>
    </header>

    <main v-if="!sessionActive && !completed" class="study-setup">
      <div class="setup-heading"><span class="eyebrow">专注学习</span><h1>选择本次学习方式</h1><p>到期复习会优先出现，新词完成后自动加入记忆曲线。</p></div>
      <div class="segmented mode-segments">
        <button v-for="item in modeOptions" :key="item.id" :class="{ active: selectedMode === item.id }" @click="selectedMode = item.id">
          <component :is="item.icon" :size="20" /><span>{{ item.name }}</span>
        </button>
      </div>
      <div class="segmented source-segments">
        <button v-for="item in sourceOptions" :key="item.id" :class="{ active: source === item.id }" @click="source = item.id">
          <component :is="item.icon" :size="20" /><span>{{ item.name }}</span>
        </button>
      </div>
      <div class="setup-summary">
        <div><span>每日新词</span><b>{{ settings.values.dailyNewLimit }}</b></div>
        <div><span>每日复习上限</span><b>{{ settings.values.dailyReviewLimit }}</b></div>
        <div><span>学习来源</span><b>{{ sourceLabel }}</b></div>
      </div>
      <div v-if="source === 'daily' && selectedMode !== 'test'" class="plan-preview"><p>{{ planPreview ? `本次预计：${planPreview.reviewCount} 个复习 · ${planPreview.newCount} 个新词` : '正在读取今日计划...' }}</p><small>{{ planPreview?.reason }}</small><label>今日新词目标<input v-model.number="newWordOverride" type="number" min="0" :max="settings.values.dailyNewLimit" @change="loadPlanPreview" /></label><small v-if="planPreview && !planPreview.deadlineFeasible">当前计划无法按期完成，建议调整截止日期。</small></div>
      <button class="primary-btn large" :disabled="loading" @click="startSession"><Play :size="19" fill="currentColor" />{{ loading ? '正在生成计划...' : '开始本次学习' }}</button>
    </main>

    <main v-else-if="completed" class="study-complete">
      <div class="complete-mark"><Trophy :size="36" /></div>
      <span class="eyebrow">本次完成</span>
      <h1>{{ words.length ? (selectedMode === 'test' ? '测试完成' : '学习计划已完成') : '当前没有待学单词' }}</h1>
      <p>{{ words.length ? '新的复习时间已经根据本次表现安排。' : '可以激活其他词库，或稍后回来复习。' }}</p>
        <div v-if="words.length && selectedMode === 'test'" class="test-report">
          <b>{{ testResult.grade }} · {{ testResult.percent }}%</b>
          <p>答对 {{ sessionStats.correct }} / {{ sessionStats.total }} 题 · {{ testResult.label }}</p>
          <p>测试会更新答过的词的复习日期，今日计划额度单独计算。</p>
        </div>
        <div v-if="words.length" class="completion-stats">
          <div><b>{{ sessionStats.total }}</b><span>完成题目</span></div>
          <div><b>{{ accuracy }}%</b><span>本次正确率</span></div>
          <div><b>{{ formatDuration(sessionStats.duration) }}</b><span>学习时长</span></div>
        </div>
        <p v-if="words.length" class="completion-breakdown">新词 {{ sessionStats.newWords }} · 复习 {{ sessionStats.reviewed }}<span v-if="wrongWords.length"> · 错题 {{ wrongWords.length }}</span></p>
        <div v-if="wrongWords.length" class="wrong-words"><span>需加强：</span><em v-for="word in wrongWords" :key="word">{{ word }}</em></div>
        <div class="completion-actions"><button v-if="wrongWordIds.length" class="secondary-btn" @click="startWrongReview">复习本次错题</button><button class="secondary-btn" @click="endSession">返回首页</button><button class="primary-btn" @click="restart">再学一组</button></div>
    </main>

    <main v-else class="study-stage">
      <div class="queue-meta"><span class="status-chip" :class="currentWord.queue_type">{{ ({ new: '新词', review: '复习', test: '测试' })[currentWord.queue_type] || '复习' }}</span><span>{{ modeName(currentMode) }}</span><span>{{ currentWord.vocabulary_name }}</span></div>

      <section v-if="currentMode === 'flashcard'" class="study-card flashcard" :class="{ revealed }">
        <div class="card-front">
          <button class="speak-btn" title="朗读 (P)" @click="speak"><Volume2 :size="20" /></button>
          <h1 class="speak-word" title="点击朗读" @click="speak">{{ currentWord.word }}</h1><p class="phonetic">{{ currentWord.phonetic || ' ' }}</p>
        </div>
        <div v-if="revealed" class="card-answer">
          <ol class="definition-list"><li v-for="item in currentWord.definition" :key="item">{{ item }}</li></ol>
          <p v-if="settings.values.showExamples && currentWord.examples?.[0]" class="example">{{ currentWord.examples[0] }}</p>
        </div>
        <button v-if="!revealed" class="primary-btn reveal-btn" @click="revealCard">显示答案 <span>Space</span></button>
        <div v-if="!revealed" class="study-actions">
          <button class="text-btn" :disabled="!canSkip" @click="skip"><SkipForward :size="17" />稍后再学</button>
          <button class="text-btn" :disabled="submitting" @click="toggleFavorite"><Star :size="17" :fill="currentWord.is_favorited ? 'currentColor' : 'none'" />{{ currentWord.is_favorited ? '已收藏' : '收藏' }}</button>
        </div>
      </section>

      <section v-else-if="currentMode === 'spelling'" class="study-card spelling-card">
        <span class="question-label">根据释义拼写单词</span>
        <h2>{{ currentWord.definition[0] }}</h2>
        <p v-if="currentWord.phonetic" class="phonetic">{{ currentWord.phonetic }}</p>
        <form @submit.prevent="submitSpelling">
          <input ref="spellingInput" v-model="answer" autocomplete="off" spellcheck="false" :readonly="Boolean(feedback)" :aria-invalid="feedback ? !feedback.correct : undefined" aria-keyshortcuts="Enter" :maxlength="Math.max(30, currentWord.word.length + 8)" placeholder="输入英文单词" @keydown.enter.prevent="handleSpellingEnter" />
          <span class="letter-count">{{ answer.length }} / {{ currentWord.word.length }} 个字母</span>
          <button v-if="!feedback" class="primary-btn" :disabled="!answer.trim() || submitting">{{ submitting ? '正在保存...' : '检查答案' }}</button>
        </form>
        <div v-if="feedback" class="answer-feedback" :class="feedbackClass" aria-live="polite">
          <component :is="feedbackIcon" :size="22" />
          <div><b>{{ feedbackTitle }}</b><span v-if="feedbackDetail">{{ feedbackDetail }}</span></div>
          <button v-if="speech.manual" class="icon-btn" title="朗读 (P)" @click="speak"><Volume2 :size="19" /></button>
        </div>
        <div v-if="!feedback" class="study-actions">
          <button class="text-btn" :disabled="!canSkip" @click="skip"><SkipForward :size="17" />稍后再学</button>
          <button class="text-btn" :disabled="submitting" @click="toggleFavorite"><Star :size="17" :fill="currentWord.is_favorited ? 'currentColor' : 'none'" />{{ currentWord.is_favorited ? '已收藏' : '收藏' }}</button>
        </div>
      </section>

      <section v-else class="study-card choice-card">
        <button class="speak-btn" title="朗读 (P)" @click="speak"><Volume2 :size="20" /></button>
        <span class="question-label">选择正确释义</span>
        <h1 class="speak-word" title="点击朗读" @click="speak">{{ currentWord.word }}</h1><p class="phonetic">{{ currentWord.phonetic || ' ' }}</p>
        <div class="choice-grid">
          <button v-for="(option, index) in choices" :key="option" :disabled="Boolean(feedback) || submitting" :class="choiceClass(option)" :title="`${String.fromCharCode(65 + index)} / ${index + 1}`" :aria-keyshortcuts="`${String.fromCharCode(65 + index)} ${index + 1}`" @click="submitChoice(option)">
            <span>{{ String.fromCharCode(65 + index) }}</span><b>{{ option }}</b>
          </button>
        </div>
        <div v-if="!feedback" class="study-actions">
          <button class="text-btn" :disabled="!canSkip" @click="skip"><SkipForward :size="17" />稍后再学</button>
          <button class="text-btn" :disabled="submitting" @click="toggleFavorite"><Star :size="17" :fill="currentWord.is_favorited ? 'currentColor' : 'none'" />{{ currentWord.is_favorited ? '已收藏' : '收藏' }}</button>
        </div>
      </section>

      <div v-if="revealed && currentMode === 'flashcard' && !feedback" class="rating-panel">
        <p>你记得多清楚？</p>
        <div class="ratings"><button v-for="rating in ratings" :key="rating.value" :class="rating.class" :disabled="submitting" @click="submit(rating.value)"><b>{{ rating.value }}</b><span>{{ rating.label }}</span></button></div>
      </div>
      <div v-else-if="feedback" class="next-panel"><MistakeReasonPicker v-if="!feedback.correct && feedback.historyId" :history-id="feedback.historyId" /><button class="primary-btn" aria-keyshortcuts="Enter" :disabled="submitting || !feedback.recorded" @click="nextWord">{{ submitting ? '正在保存...' : '下一题' }} <ArrowRight :size="18" /></button></div>
    </main>

    <div v-if="paused" class="pause-layer">
      <div><Pause :size="32" /><h2>学习已暂停</h2><p>已提交的答案已保存；结束后可从今日计划继续。</p><button class="primary-btn" @click="resume">继续学习</button><button class="text-btn" @click="endSession">结束本次学习</button></div>
    </div>
    <WordDrawer :open="drawerOpen" :word-id="currentWord?.id" @close="drawerOpen = false" @updated="updateCurrent" />
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, onActivated, ref, watch } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { ArrowLeft, ArrowRight, BadgeCheck, CalendarCheck, CircleAlert, CircleCheck, CircleX, ClipboardCheck, Keyboard, Layers3, PanelRightOpen, Pause, Play, RefreshCw, Shuffle, SkipForward, Star, TriangleAlert, Trophy, Volume2 } from 'lucide-vue-next'
import WordDrawer from '@/components/WordDrawer.vue'
import MistakeReasonPicker from '@/components/MistakeReasonPicker.vue'
import { refreshReminders } from '@/services/reminders.js'
import { api } from '@/services/api.js'
import { calculateQuality, spellingFeedback } from '@/algorithms/anki.js'
import { canSkipQuestion, choiceShortcutIndex, speechPolicy, spellingEnterAction, testGrade } from '@/algorithms/study-interaction.js'
import { useSettingsStore } from '@/stores/settings.js'
import { useToast } from '@/composables/useToast.js'
import { useSpeech } from '@/composables/useSpeech.js'
import { App as CapacitorApp } from '@capacitor/app'

defineOptions({ name: 'StudyView' })

const route = useRoute(); const router = useRouter(); const settings = useSettingsStore(); const toast = useToast()
const { speak: speakWord, stop: stopSpeech } = useSpeech()
const modeOptions = [
  { id: 'flashcard', name: '卡片', icon: Layers3 }, { id: 'spelling', name: '拼写', icon: Keyboard },
  { id: 'choice', name: '选择', icon: BadgeCheck }, { id: 'mixed', name: '混合', icon: Shuffle },
  { id: 'test', name: '测试', icon: ClipboardCheck }
]
const sourceOptions = [
  { id: 'daily', name: '今日', icon: CalendarCheck }, { id: 'mistakes', name: '错题', icon: TriangleAlert }, { id: 'favorites', name: '收藏', icon: Star },
  { id: 'consolidate', name: '巩固', icon: RefreshCw }
]
const ratings = [
  { value: 0, label: '忘记', class: 'fail' }, { value: 1, label: '模糊', class: 'fail' },
  { value: 2, label: '困难', class: 'hard' }, { value: 3, label: '犹豫', class: 'okay' },
  { value: 4, label: '轻松', class: 'good' }, { value: 5, label: '熟练', class: 'easy' }
]
const selectedMode = ref(['flashcard','spelling','choice','mixed','test'].includes(route.query.mode) ? route.query.mode : 'choice')
const source = ref(['daily','mistakes','favorites','consolidate','tag'].includes(route.query.source) ? route.query.source : 'daily')
const tagId = ref(route.query.tagId ? Number(route.query.tagId) : null)
const mistakeReason = ref(route.query.mistakeReason || '')
const planPreview = ref(null); const newWordOverride = ref(null)
let planPreviewRequest = 0
const loading = ref(false); const sessionActive = ref(false); const completed = ref(false); const paused = ref(false)
const submitting = ref(false)
const words = ref([]); const modes = ref([]); const choicePool = ref([]); const currentIndex = ref(0)
const revealed = ref(false); const answer = ref(''); const feedback = ref(null); const choices = ref([])
const selectedChoice = ref(''); const drawerOpen = ref(false); const spellingInput = ref(null)
const startedAt = ref(0); const questionStartedAt = ref(0); const pausedAt = ref(0); const pausedTotal = ref(0)
const sessionStats = ref({ total: 0, correct: 0, duration: 0, newWords: 0, reviewed: 0 })
const wrongWords = ref([])
const wrongWordIds = ref([])
let backButtonListener = null
const canSkip = computed(() => canSkipQuestion({
  submitting: submitting.value, feedback: feedback.value,
  index: currentIndex.value, count: words.value.length
}))
const currentWord = computed(() => words.value[currentIndex.value] || null)
const immersive = computed(() => sessionActive.value || completed.value)
const currentMode = computed(() => modes.value[currentIndex.value] || selectedMode.value)
const progress = computed(() => words.value.length ? Math.round(currentIndex.value / words.value.length * 100) : 0)
const accuracy = computed(() => sessionStats.value.total ? Math.round(sessionStats.value.correct / sessionStats.value.total * 100) : 0)
const sourceLabel = computed(() => selectedMode.value === 'test' ? '随机 20 题' : ({ daily: '今日计划', mistakes: '错题本', favorites: '收藏夹', consolidate: '巩固复习', tag: '标签专项' })[source.value])
const testResult = computed(() => testGrade(sessionStats.value.correct, sessionStats.value.total))
const speech = computed(() => speechPolicy({
  mode: currentMode.value,
  phase: (feedback.value || revealed.value) ? 'revealed' : 'question',
  autoPronounce: settings.values.autoPronounce,
  speakOnReveal: settings.values.speakOnReveal
}))
const feedbackClass = computed(() => {
  if (!feedback.value) return ''
  if (feedback.value.tier === 'close') return 'close'
  return feedback.value.correct ? 'correct' : 'incorrect'
})
const feedbackIcon = computed(() => {
  if (!feedback.value) return CircleCheck
  if (feedback.value.tier === 'close') return CircleAlert
  return feedback.value.correct ? CircleCheck : CircleX
})
const feedbackTitle = computed(() => {
  if (!feedback.value) return ''
  if (feedback.value.tier === 'close') return `接近正确：${currentWord.value.word}`
  return feedback.value.correct ? '拼写正确' : `正确答案：${currentWord.value.word}`
})
const feedbackDetail = computed(() => (feedback.value && feedback.value.tier !== 'exact') ? `你的答案：${answer.value || '未作答'}` : '')
const emit = defineEmits(['immersive-change'])

watch(immersive, (value) => emit('immersive-change', value), { immediate: true })

function shuffled(items) { return [...items].sort(() => Math.random() - 0.5) }
function modeName(mode) { return ({ flashcard: '卡片', spelling: '拼写', choice: '选择题', test: '测验' })[mode] }
function prepareQuestion() {
  revealed.value = false; answer.value = ''; feedback.value = null; selectedChoice.value = ''; submitting.value = false; questionStartedAt.value = Date.now()
  if (currentMode.value === 'choice') {
    const correct = currentWord.value.definition[0]
    const distractors = shuffled(choicePool.value.filter((item) => item && item !== correct)).slice(0, 3)
    choices.value = shuffled([correct, ...distractors])
  }
  if (speech.value.auto) speak()
  if (currentMode.value === 'spelling') nextTick(() => spellingInput.value?.focus())
}
async function startSession() {
  if (loading.value) return
  loading.value = true
  try {
    const plan = await api.dailyPlan({ ...settings.values, tagId: tagId.value, mistakeReason: mistakeReason.value, newWordOverride: newWordOverride.value }, selectedMode.value === 'test' ? 'test' : source.value)
    words.value = plan.words; choicePool.value = plan.choicePool || []
    modes.value = words.value.map((word) => {
      if (word.queue_type === 'new' || word.status === 'new') return 'choice'
      return selectedMode.value === 'mixed' ? shuffled(['flashcard','spelling','choice'])[0] : selectedMode.value === 'test' ? shuffled(['spelling','choice'])[0] : selectedMode.value
    })
    currentIndex.value = 0; sessionStats.value = { total: 0, correct: 0, duration: 0, newWords: 0, reviewed: 0 }; wrongWords.value = []; wrongWordIds.value = []; startedAt.value = Date.now(); pausedTotal.value = 0
    if (!words.value.length) { completed.value = true; sessionActive.value = false }
    else { sessionActive.value = true; completed.value = false; prepareQuestion() }
  } catch (error) { toast.error(error.message) }
  finally { loading.value = false }
}
async function submit(quality) {
  if (!currentWord.value || submitting.value || feedback.value?.recorded) return false
  submitting.value = true
  const elapsed = Math.max(0, Math.round((Date.now() - questionStartedAt.value) / 1000))
  let shouldAdvance = false
  try {
    const result = await api.submitAnswer({ wordId: currentWord.value.id, quality, mode: currentMode.value, sessionMode: selectedMode.value, timeSpent: elapsed, reset: source.value === 'consolidate', options: { ...settings.reviewOptions } })
    sessionStats.value.total += 1
    if (result.wasNew) sessionStats.value.newWords += 1
    else sessionStats.value.reviewed += 1
    if (quality >= 3) sessionStats.value.correct += 1
    else {
      wrongWords.value.push(currentWord.value.word)
      if (!wrongWordIds.value.includes(currentWord.value.id)) wrongWordIds.value.push(currentWord.value.id)
    }
    if (currentMode.value === 'flashcard' && quality >= 3) shouldAdvance = true
    else {
      if (!feedback.value) feedback.value = { correct: false, quality }
      feedback.value.recorded = true; feedback.value.historyId = result.historyId
    }
    refreshReminders({ ...settings.values }).catch(() => {})
    return true
  } catch (error) {
    feedback.value = null
    selectedChoice.value = ''
    toast.error(error.message)
    if (currentMode.value === 'spelling') nextTick(() => spellingInput.value?.focus())
    return false
  } finally {
    submitting.value = false
    if (shouldAdvance) nextWord()
  }
}
async function submitSpelling() {
  if (feedback.value || submitting.value || !answer.value.trim()) return
  const result = spellingFeedback(answer.value, currentWord.value.word)
  feedback.value = { correct: result.quality >= 3, quality: result.quality, tier: result.tier, recorded: false }
  if (speech.value.auto) speak()
  await submit(result.quality)
}
function handleSpellingEnter() {
  const action = spellingEnterAction({
    hasAnswer: Boolean(answer.value.trim()),
    hasFeedback: Boolean(feedback.value),
    feedbackRecorded: Boolean(feedback.value?.recorded),
    submitting: submitting.value,
  })
  if (action === 'submit') submitSpelling()
  else if (action === 'next') nextWord()
}
async function submitChoice(option) {
  if (feedback.value || submitting.value) return
  selectedChoice.value = option
  const quality = calculateQuality('choice', option, currentWord.value.definition[0], Date.now() - questionStartedAt.value)
  feedback.value = { correct: quality >= 3, quality, recorded: false }
  if (speech.value.auto) speak()
  await submit(quality)
}
function choiceClass(option) {
  if (!feedback.value) return ''
  if (option === currentWord.value.definition[0]) return 'correct'
  if (option === selectedChoice.value) return 'incorrect'
  return 'muted'
}
function nextWord() {
  if (submitting.value || (feedback.value && !feedback.value.recorded)) return
  if (currentIndex.value >= words.value.length - 1) {
    sessionStats.value.duration = Math.max(0, Math.round((Date.now() - startedAt.value - pausedTotal.value) / 1000))
    sessionActive.value = false; completed.value = true; return
  }
  currentIndex.value += 1; prepareQuestion()
}
function skip() {
  if (!canSkip.value) return
  const word = words.value.splice(currentIndex.value, 1)[0]; const mode = modes.value.splice(currentIndex.value, 1)[0]
  words.value.push(word); modes.value.push(mode); prepareQuestion()
}
const pendingFavorites = new Set()
async function toggleFavorite() {
  const word = currentWord.value
  if (!word || pendingFavorites.has(word.id)) return
  const previous = word.is_favorited
  const favorited = !previous
  pendingFavorites.add(word.id)
  word.is_favorited = favorited
  try {
    await api.updateWord(word.id, { is_favorited: favorited })
    toast.success(favorited ? '已加入收藏' : '已取消收藏')
  } catch (error) {
    word.is_favorited = previous
    toast.error(error.message)
  } finally {
    pendingFavorites.delete(word.id)
  }
}
function updateCurrent(updated) { Object.assign(currentWord.value, updated) }
function speak() { if (currentWord.value) speakWord(currentWord.value.word) }
function revealCard() { revealed.value = true; if (speech.value.auto) speak() }
function pauseStudy() { if (!sessionActive.value || paused.value || submitting.value) return; pausedAt.value = Date.now(); paused.value = true }
function resume() { pausedTotal.value += Date.now() - pausedAt.value; paused.value = false; if (currentMode.value === 'spelling') nextTick(() => spellingInput.value?.focus()) }
function handleBack() {
  if (sessionActive.value && !paused.value) { pauseStudy(); return }
  if (!sessionActive.value) endSession()
}
function endSession() {
  sessionActive.value = false; completed.value = false; paused.value = false
  router.push('/')
}
function startWrongReview() {
  const ids = new Set(wrongWordIds.value)
  const retryWords = words.value.filter((word) => ids.has(word.id))
  if (!retryWords.length) return
  const retryModes = retryWords.map((word) => selectedMode.value === 'mixed' ? 'choice' : (selectedMode.value === 'test' ? 'choice' : selectedMode.value))
  words.value = retryWords; modes.value = retryModes; currentIndex.value = 0; sessionStats.value = { total: 0, correct: 0, duration: 0, newWords: 0, reviewed: 0 }; wrongWords.value = []; wrongWordIds.value = []; startedAt.value = Date.now(); pausedTotal.value = 0; completed.value = false; sessionActive.value = true; paused.value = false; prepareQuestion()
}
function restart() { completed.value = false; startSession() }
function formatDuration(seconds) { return seconds < 60 ? `${seconds} 秒` : `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒` }
function syncViewport() {
  const offset = window.visualViewport
    ? Math.max(0, window.innerHeight - window.visualViewport.height - window.visualViewport.offsetTop)
    : 0
  document.documentElement.style.setProperty('--keyboard-offset', `${offset}px`)
}
function handleKey(event) {
  if (route.name !== 'study') return
  if (event.key === 'Escape' && drawerOpen.value) { drawerOpen.value = false; return }
  if (event.key === 'Escape' && sessionActive.value) { event.preventDefault(); if (paused.value) resume(); else pauseStudy(); return }
  if (paused.value || !sessionActive.value) return
  if (drawerOpen.value) return
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target?.isContentEditable) return
  if (feedback.value && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); nextWord(); return }
  if (event.key === ' ' && currentMode.value === 'flashcard') { event.preventDefault(); revealCard(); return }
  if (/^[0-5]$/.test(event.key) && currentMode.value === 'flashcard' && revealed.value) { submit(Number(event.key)); return }
  if (event.key.toLowerCase() === 'f') { toggleFavorite(); return }
  if (event.key.toLowerCase() === 's') { skip(); return }
  if (event.key.toLowerCase() === 'p') { if (speech.value.manual) speak(); return }
  if (currentMode.value === 'choice' && !feedback.value) {
    const index = choiceShortcutIndex(event.key)
    if (index >= 0 && choices.value[index]) { event.preventDefault(); submitChoice(choices.value[index]) }
  }
}
async function loadPlanPreview() {
  const request = ++planPreviewRequest
  try { const result = await api.getPlanPreview({ ...settings.values, newWordOverride: newWordOverride.value }); if (request === planPreviewRequest) planPreview.value = result }
  catch (error) { toast.error(error.message) }
}
onBeforeRouteLeave(() => { if (sessionActive.value) { pauseStudy(); return false } })
onMounted(() => { window.addEventListener('keydown', handleKey); loadPlanPreview() })
onActivated(() => {
  emit('immersive-change', immersive.value)
  if (sessionActive.value) return
  if (route.query.mode) selectedMode.value = route.query.mode
  if (route.query.source) source.value = route.query.source
  if (route.query.tagId) tagId.value = Number(route.query.tagId)
  mistakeReason.value = route.query.mistakeReason || ''
  if (route.query.start === '1') { router.replace({ name: 'study', query: { mode: selectedMode.value, source: source.value, tagId: tagId.value || undefined, mistakeReason: mistakeReason.value || undefined } }); startSession() }
  else loadPlanPreview()
})
onMounted(async () => {
  if (!window.Capacitor?.isNativePlatform?.() || window.Capacitor.getPlatform?.() !== 'android') return
  backButtonListener = await CapacitorApp.addListener('backButton', ({ canGoBack }) => {
    if (route.name !== 'study') { if (canGoBack) router.back(); else router.push('/'); return }
    if (drawerOpen.value) { drawerOpen.value = false; return }
    if (sessionActive.value && !paused.value) { pauseStudy(); return }
    if (completed.value) { router.push('/'); return }
    if (paused.value) return
    if (canGoBack) router.back()
    else router.push('/')
  })
})
onMounted(() => window.visualViewport?.addEventListener('resize', syncViewport))
onBeforeUnmount(() => window.visualViewport?.removeEventListener('resize', syncViewport))
onBeforeUnmount(async () => { window.removeEventListener('keydown', handleKey); stopSpeech(); await backButtonListener?.remove(); backButtonListener = null })
</script>

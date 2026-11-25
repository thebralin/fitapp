<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BackupPanel from '../components/BackupPanel.vue'
import BodyFatCalc from '../components/BodyFatCalc.vue'
import Icon from '../components/Icon.vue'
import IconBlob from '../components/IconBlob.vue'
import ThemePicker from '../components/ThemePicker.vue'
import { haptic, toast } from '../composables/feedback'
import { soundOn } from '../composables/sound'
import { getProfile, saveProfile } from '../db'
import { EQUIPMENT_OPTIONS, EXPERIENCE_OPTIONS, ProfileSchema, type Profile } from '../domain/profile'

const route = useRoute()
const router = useRouter()
const first = computed(() => route.query.first === '1')

const GOAL_PRESETS = [
  { text: 'Похудеть', icon: 'flame' },
  { text: 'Набор массы', icon: 'dumbbell' },
  { text: 'Сушка', icon: 'drop' },
  { text: 'Рельеф и тонус', icon: 'sparkle' },
  { text: 'Здоровье и выносливость', icon: 'heart' },
] as const
const EXPERIENCE_ICON = { none: 'seed', beginner: 'sprout', intermediate: 'leaf', advanced: 'tree' } as const
const HOME_EQUIPMENT = ['body only', 'pull-up bar', 'bench', 'dumbbell', 'kettlebells', 'bands', 'exercise ball', 'foam roll']
const GYM_EQUIPMENT = ['barbell', 'e-z curl bar', 'cable', 'machine', 'medicine ball']
const DAYS_HINT: Record<number, string> = {
  1: 'Для старта — уже хорошо',
  2: 'Спокойный темп',
  3: 'Золотая середина',
  4: 'Серьёзный настрой',
  5: 'Почти каждый день',
  6: 'Максимум — не забывай отдыхать',
}

const f = reactive({
  name: '',
  sex: 'male' as Profile['sex'],
  birthYear: '',
  heightCm: '',
  weightKg: '',
  goal: '',
  targetWeightKg: '',
  bodyFatPct: '',
  experience: 'beginner' as Profile['experience'],
  daysPerWeek: 3,
  sessionMinutes: 45,
  equipment: ['body only'] as string[],
  limitations: '',
})
const errors = ref<Record<string, string>>({})
const dirty = ref(false)
const loaded = ref(false)

const str = (n: number | undefined) => (n === undefined ? '' : String(n).replace('.', ','))
const num = (s: string) => {
  if (!s.trim()) return undefined
  const n = Number(s.replace(',', '.').replace(/\s/g, ''))
  return Number.isFinite(n) ? n : NaN
}

getProfile().then(async (p) => {
  if (p) {
    Object.assign(f, {
      name: p.name,
      sex: p.sex,
      birthYear: str(p.birthYear),
      heightCm: str(p.heightCm),
      weightKg: str(p.weightKg),
      goal: p.goal,
      targetWeightKg: str(p.targetWeightKg),
      bodyFatPct: str(p.bodyFatPct),
      experience: p.experience,
      daysPerWeek: p.daysPerWeek,
      sessionMinutes: p.sessionMinutes,
      equipment: [...p.equipment],
      limitations: p.limitations,
    })
  }
  loaded.value = true
  await nextTick()
  dirty.value = false
})

watch(f, () => {
  if (loaded.value) dirty.value = true
})

function toggleEquipment(key: string) {
  if (key === 'body only') return
  haptic(6)
  const i = f.equipment.indexOf(key)
  if (i === -1) f.equipment.push(key)
  else f.equipment.splice(i, 1)
}

const FIELD_NAMES: Record<string, string> = {
  birthYear: 'Год рождения',
  heightCm: 'Рост',
  weightKg: 'Вес',
  targetWeightKg: 'Желаемый вес',
  bodyFatPct: 'Процент жира',
}

/** Шаги мастера при первом запуске; в обычном режиме — разделы профиля. */
const STEPS = [
  { icon: 'profile', title: 'Давай знакомиться', sub: 'Как к тебе обращаться?', fields: ['name', 'sex'] },
  { icon: 'ruler', title: 'Немного цифр', sub: 'Нужны для расчёта калорий и нагрузки.', fields: ['birthYear', 'heightCm', 'weightKg'] },
  { icon: 'target', title: 'Какая цель?', sub: 'Выбери вариант или опиши своими словами.', fields: ['goal', 'targetWeightKg', 'bodyFatPct'] },
  { icon: 'calendarCheck', title: 'Ритм тренировок', sub: 'Честно — так план будет реалистичным.', fields: ['experience', 'daysPerWeek', 'sessionMinutes'] },
  { icon: 'home', title: 'Что есть под рукой?', sub: 'И есть ли то, что нельзя делать.', fields: ['equipment', 'limitations'] },
] as const
const step = ref(0)
const isLast = computed(() => step.value === STEPS.length - 1)

function candidate() {
  return {
    name: f.name,
    sex: f.sex,
    birthYear: num(f.birthYear),
    heightCm: num(f.heightCm),
    weightKg: num(f.weightKg),
    goal: f.goal,
    targetWeightKg: num(f.targetWeightKg),
    bodyFatPct: num(f.bodyFatPct),
    experience: f.experience,
    daysPerWeek: f.daysPerWeek,
    sessionMinutes: f.sessionMinutes,
    equipment: f.equipment,
    limitations: f.limitations,
  }
}

/** Проверяет профиль. only — проверять только эти поля (для шага мастера). */
function validate(only?: readonly string[]): Profile | null {
  const c = candidate()
  const r = ProfileSchema.safeParse(c)
  const e: Record<string, string> = {}
  if (!r.success) {
    for (const issue of r.error.issues) {
      const key = String(issue.path[0])
      if (e[key] || (only && !only.includes(key))) continue
      const value = (c as Record<string, unknown>)[key]
      e[key] =
        value === undefined
          ? 'Заполни это поле'
          : Number.isNaN(value)
            ? 'Нужно число'
            : key in FIELD_NAMES
              ? `${FIELD_NAMES[key]}: проверь значение`
              : issue.message
    }
  }
  errors.value = e
  if (Object.keys(e).length) {
    haptic([20, 40, 20])
    nextTick(() => document.querySelector('.invalid')?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
    return null
  }
  return r.success ? r.data : null
}

function next() {
  if (!validate(STEPS[step.value].fields)) return
  haptic(10)
  step.value++
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
function back() {
  errors.value = {}
  step.value = Math.max(0, step.value - 1)
}

async function submit() {
  const data = validate()
  if (!data) return
  await saveProfile(data)
  dirty.value = false
  if (first.value) {
    toast(`Приятно познакомиться, ${data.name}!`, { icon: 'sparkle', tone: 'success' })
    router.replace({ name: 'plan-new' })
  } else {
    toast('Профиль сохранён', { icon: 'check', tone: 'success' })
  }
}

const show = (i: number) => !first.value || step.value === i
const initial = computed(() => (f.name.trim()[0] ?? '').toUpperCase())
</script>

<template>
  <main class="screen profile" :class="{ 'no-tabbar': first, wizard: first }">
    <!-- Шапка мастера -->
    <header v-if="first" class="wiz-head">
      <div class="row">
        <button v-if="step > 0" type="button" class="icon-btn" aria-label="Назад" @click="back"><Icon name="back" /></button>
        <div class="wiz-progress" role="progressbar" :aria-valuenow="step + 1" :aria-valuemax="STEPS.length">
          <span v-for="(_, i) in STEPS" :key="i" :class="{ on: i <= step }" />
        </div>
        <span class="small muted num">{{ step + 1 }}/{{ STEPS.length }}</span>
      </div>
      <Transition name="swap" mode="out-in">
        <div :key="step" class="wiz-title">
          <IconBlob :icon="STEPS[step].icon" :size="76" />
          <h1>{{ STEPS[step].title }}</h1>
          <p class="muted">{{ STEPS[step].sub }}</p>
        </div>
      </Transition>
    </header>

    <!-- Шапка профиля -->
    <header v-else class="me rise">
      <div class="avatar num" aria-hidden="true"><template v-if="initial">{{ initial }}</template><Icon v-else name="profile" :size="34" /></div>
      <div class="me-text">
        <h1>{{ f.name || 'Профиль' }}</h1>
        <p v-if="f.goal" class="muted small row goal-line"><Icon name="target" :size="16" class="accent-text" /> {{ f.goal }}</p>
      </div>
    </header>

    <template v-if="!first && loaded">
      <section class="card stack rise">
        <h2 class="sec-h"><span class="sec-ico"><Icon name="palette" :size="20" /></span> Оформление</h2>
        <ThemePicker />
        <div class="spread setting">
          <span>
            <b>Звуки таймера</b><br />
            <span class="small muted">Сигналы обратного отсчёта и конца отдыха</span>
          </span>
          <button type="button" class="switch" role="switch" :aria-checked="soundOn" aria-label="Звуки таймера" @click="soundOn = !soundOn" />
        </div>
      </section>
    </template>

    <form v-if="loaded" class="stack form" novalidate @submit.prevent="first && !isLast ? next() : submit()">
      <!-- 1. Имя и пол -->
      <section v-show="show(0)" :class="{ card: !first }" class="stack sec">
        <h2 v-if="!first" class="sec-h"><span class="sec-ico"><Icon name="profile" :size="20" /></span> Обо мне</h2>
        <div class="field">
          <label for="p-name">Имя</label>
          <input id="p-name" v-model="f.name" class="input" :class="{ invalid: errors.name }" autocomplete="given-name" placeholder="Как тебя зовут?" />
          <span v-if="errors.name" class="error">{{ errors.name }}</span>
        </div>
        <div class="field">
          <span class="label">Пол</span>
          <div class="sex" role="group" aria-label="Пол">
            <button type="button" class="opt" :aria-pressed="f.sex === 'male'" @click="f.sex = 'male'"><span class="opt-ico"><Icon name="male" :size="22" /></span> Мужской</button>
            <button type="button" class="opt" :aria-pressed="f.sex === 'female'" @click="f.sex = 'female'"><span class="opt-ico"><Icon name="female" :size="22" /></span> Женский</button>
          </div>
          <span class="hint">Нужен для формул калорий и процента жира.</span>
        </div>
      </section>

      <!-- 2. Параметры -->
      <section v-show="show(1)" :class="{ card: !first }" class="stack sec">
        <h2 v-if="!first" class="sec-h"><span class="sec-ico"><Icon name="ruler" :size="20" /></span> Параметры</h2>
        <div class="grid-3">
          <div class="field">
            <label for="p-year">Год рождения</label>
            <input id="p-year" v-model="f.birthYear" class="input num-input" :class="{ invalid: errors.birthYear }" inputmode="numeric" placeholder="1996" />
          </div>
          <div class="field">
            <label for="p-h">Рост, см</label>
            <input id="p-h" v-model="f.heightCm" class="input num-input" :class="{ invalid: errors.heightCm }" inputmode="decimal" placeholder="175" />
          </div>
          <div class="field">
            <label for="p-w">Вес, кг</label>
            <input id="p-w" v-model="f.weightKg" class="input num-input" :class="{ invalid: errors.weightKg }" inputmode="decimal" placeholder="70" />
          </div>
        </div>
        <p v-for="k in ['birthYear', 'heightCm', 'weightKg']" v-show="errors[k]" :key="k" class="error small">{{ errors[k] }}</p>
      </section>

      <!-- 3. Цель -->
      <section v-show="show(2)" :class="{ card: !first }" class="stack sec">
        <h2 v-if="!first" class="sec-h"><span class="sec-ico"><Icon name="target" :size="20" /></span> Цель</h2>
        <div class="goals">
          <button v-for="g in GOAL_PRESETS" :key="g.text" type="button" class="opt" :aria-pressed="f.goal === g.text" @click="f.goal = g.text">
            <span class="opt-ico"><Icon :name="g.icon" :size="22" /></span> {{ g.text }}
          </button>
        </div>
        <div class="field">
          <label for="p-goal">Своими словами</label>
          <textarea id="p-goal" v-model="f.goal" class="input" :class="{ invalid: errors.goal }" rows="2" placeholder="Например: убрать живот к лету и начать подтягиваться" />
          <span v-if="errors.goal" class="error">{{ errors.goal }}</span>
        </div>
        <div class="grid-2">
          <div class="field">
            <label for="p-tw">Желаемый вес, кг</label>
            <input id="p-tw" v-model="f.targetWeightKg" class="input" :class="{ invalid: errors.targetWeightKg }" inputmode="decimal" placeholder="необязательно" />
          </div>
          <div class="field">
            <label for="p-bf">Процент жира</label>
            <input id="p-bf" v-model="f.bodyFatPct" class="input" :class="{ invalid: errors.bodyFatPct }" inputmode="decimal" placeholder="необязательно" />
          </div>
        </div>
        <p v-for="k in ['targetWeightKg', 'bodyFatPct']" v-show="errors[k]" :key="k" class="error small">{{ errors[k] }}</p>
        <BodyFatCalc :sex="f.sex" :height-cm="num(f.heightCm) || undefined" @use="(v) => (f.bodyFatPct = str(v))" />
      </section>

      <!-- 4. Ритм -->
      <section v-show="show(3)" :class="{ card: !first }" class="stack sec">
        <h2 v-if="!first" class="sec-h"><span class="sec-ico"><Icon name="calendarCheck" :size="20" /></span> Тренировки</h2>
        <div class="field">
          <span class="label">Опыт</span>
          <div class="exp">
            <button
              v-for="(label, key) in EXPERIENCE_OPTIONS"
              :key="key"
              type="button"
              class="opt exp-opt"
              :aria-pressed="f.experience === key"
              @click="f.experience = key"
            >
              <span class="opt-ico"><Icon :name="EXPERIENCE_ICON[key]" :size="22" /></span>
              <span>{{ label }}</span>
            </button>
          </div>
        </div>

        <div class="field">
          <span class="label">Сколько раз в неделю</span>
          <div class="nums">
            <button v-for="n in 6" :key="n" type="button" class="num-opt num" :aria-pressed="f.daysPerWeek === n" @click="f.daysPerWeek = n">{{ n }}</button>
          </div>
          <span class="hint">{{ DAYS_HINT[f.daysPerWeek] }}</span>
        </div>

        <div class="field">
          <span class="label">Длительность тренировки</span>
          <div class="nums">
            <button v-for="n in [20, 30, 45, 60, 90]" :key="n" type="button" class="num-opt" :aria-pressed="f.sessionMinutes === n" @click="f.sessionMinutes = n">
              <span class="num">{{ n }}</span><span class="tiny">мин</span>
            </button>
          </div>
        </div>
      </section>

      <!-- 5. Инвентарь и ограничения -->
      <section v-show="show(4)" :class="{ card: !first }" class="stack sec">
        <h2 v-if="!first" class="sec-h"><span class="sec-ico"><Icon name="home" :size="20" /></span> Инвентарь и ограничения</h2>
        <div class="field">
          <span class="label">Что есть под рукой</span>
          <div class="chips">
            <button
              v-for="k in HOME_EQUIPMENT"
              :key="k"
              type="button"
              class="chip"
              :aria-pressed="f.equipment.includes(k)"
              :disabled="k === 'body only'"
              @click="toggleEquipment(k)"
            >
              <Icon v-if="f.equipment.includes(k)" name="check" :size="16" :stroke="2.6" />
              {{ EQUIPMENT_OPTIONS[k as keyof typeof EQUIPMENT_OPTIONS] }}
            </button>
          </div>
          <details class="more">
            <summary class="small">+ Тренажёрный зал</summary>
            <div class="chips">
              <button v-for="k in GYM_EQUIPMENT" :key="k" type="button" class="chip" :aria-pressed="f.equipment.includes(k)" @click="toggleEquipment(k)">
                <Icon v-if="f.equipment.includes(k)" name="check" :size="16" :stroke="2.6" />
                {{ EQUIPMENT_OPTIONS[k as keyof typeof EQUIPMENT_OPTIONS] }}
              </button>
            </div>
          </details>
        </div>

        <div class="field">
          <label for="p-lim">Ограничения и пожелания</label>
          <textarea
            id="p-lim"
            v-model="f.limitations"
            class="input"
            rows="3"
            placeholder="Например: болит правое колено, без прыжков — соседи снизу, тренируюсь только дома"
          />
          <span class="hint">Травмы, боли, что нельзя или не хочется делать.</span>
        </div>
      </section>

      <!-- Кнопки мастера -->
      <div v-if="first" class="wiz-actions">
        <button class="btn primary big block" type="submit">
          <template v-if="isLast"><Icon name="sparkle" /> Дальше — получить план</template>
          <template v-else>Дальше <Icon name="chevron" /></template>
        </button>
      </div>

      <!-- Плашка сохранения, когда есть изменения -->
      <Transition name="savebar">
        <div v-if="!first && dirty" class="savebar">
          <span class="small"><b>Есть изменения</b></span>
          <button class="btn primary sm" type="submit"><Icon name="check" :size="18" /> Сохранить</button>
        </div>
      </Transition>
    </form>

    <template v-if="!first && loaded">

      <section class="card stack">
        <h2 class="sec-h"><span class="sec-ico"><Icon name="map" :size="20" /></span> План</h2>
        <p class="small muted">{{ f.sex === 'female' ? 'Изменила' : 'Изменил' }} профиль или месяц закончился — попроси у Claude новый план.</p>
        <RouterLink class="btn soft block" :to="{ name: 'plan-new' }"><Icon name="refresh" :size="20" /> Получить новый план</RouterLink>
      </section>

      <section class="card stack">
        <h2 class="sec-h"><span class="sec-ico"><Icon name="save" :size="20" /></span> Данные</h2>
        <BackupPanel />
      </section>

      <p class="tiny faint center">FitApp · сделано с <Icon name="heart" :size="13" class="heart" /> для тех, кто не сдаётся</p>
    </template>
  </main>
</template>

<style scoped>
.form {
  gap: 16px;
}
.wizard .form {
  gap: 24px;
}
.sec {
  gap: 14px;
}
.sec-h {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* Мастер */
.wiz-head {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.wiz-head .row {
  min-height: 44px;
}
.wiz-progress {
  flex: 1;
  display: grid;
  grid-auto-flow: column;
  gap: 6px;
}
.wiz-progress span {
  height: 6px;
  border-radius: 3px;
  background: var(--surface-3);
  transition: background-color 0.4s;
}
.wiz-progress span.on {
  background: linear-gradient(90deg, var(--accent), var(--accent-2));
}
.wiz-title {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.wiz-title .blob {
  margin-bottom: 6px;
}
.wiz-actions {
  position: sticky;
  bottom: calc(var(--safe-bottom) + 12px);
  padding-top: 8px;
}

/* Шапка профиля */
.me {
  display: flex;
  align-items: center;
  gap: 16px;
}
.avatar {
  display: grid;
  place-items: center;
  width: 72px;
  height: 72px;
  flex: none;
  border-radius: 50%;
  background: linear-gradient(140deg, var(--accent), var(--accent-2));
  color: var(--on-accent);
  font-size: 36px;
  font-weight: 700;
  box-shadow: var(--shadow-accent);
}
.me-text {
  min-width: 0;
}
.me-text h1 {
  font-size: 32px;
}

/* Варианты-карточки */
.sex,
.goals {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.goals .opt:last-child {
  grid-column: span 2;
}
.opt {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 56px;
  padding: 10px 14px;
  border: 1.5px solid var(--line);
  border-radius: var(--r);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition:
    transform 0.2s var(--ease-spring),
    border-color 0.2s,
    background-color 0.2s;
}
.sec-ico {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--accent-soft);
  color: var(--accent);
}
.opt-ico {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  flex: none;
  border-radius: 11px;
  background: var(--surface-2);
  color: var(--muted);
  transition:
    background-color 0.2s,
    color 0.2s;
}
.opt[aria-pressed='true'] .opt-ico {
  background: linear-gradient(140deg, var(--accent), var(--accent-2));
  color: var(--on-accent);
}
.goal-line {
  gap: 6px;
  margin-top: 2px;
}
.heart {
  color: #f43f5e;
  vertical-align: -2px;
}
.opt:active {
  transform: scale(0.96);
}
.opt[aria-pressed='true'] {
  border-color: var(--accent);
  background: var(--accent-soft);
  font-weight: 600;
  box-shadow: 0 0 0 1px var(--accent);
}
.exp {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.nums {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: 6px;
}
.num-opt {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 56px;
  border: 1.5px solid var(--line);
  border-radius: var(--r);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-size: 22px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  transition:
    transform 0.2s var(--ease-spring),
    background-color 0.2s,
    border-color 0.2s,
    color 0.2s;
}
.num-opt .num {
  font-size: 22px;
}
.num-opt .tiny {
  font-family: var(--font);
  font-weight: 500;
  opacity: 0.8;
}
.num-opt:active {
  transform: scale(0.92);
}
.num-opt[aria-pressed='true'] {
  background: linear-gradient(140deg, var(--accent), var(--accent-2));
  border-color: transparent;
  color: var(--on-accent);
  box-shadow: var(--shadow-accent);
}
.num-opt.num {
  font-family: var(--font-num);
}
.grid-3 {
  display: grid;
  grid-template-columns: 1.15fr 1fr 1fr;
  gap: 10px;
}
.num-input {
  font-family: var(--font-num);
  font-size: 22px;
  font-weight: 600;
}
.chip:disabled {
  opacity: 1;
  cursor: default;
}
.more summary {
  color: var(--accent);
  font-weight: 600;
  cursor: pointer;
  padding: 8px 0;
  list-style: none;
}
.more summary::-webkit-details-marker {
  display: none;
}
.more .chips {
  margin-top: 4px;
}
.setting {
  padding-top: 6px;
  border-top: 1px solid var(--line);
  margin-top: 4px;
  padding-top: 14px;
}

.savebar {
  position: fixed;
  left: 50%;
  bottom: calc(var(--safe-bottom) + var(--tabbar-h) + 22px);
  transform: translateX(-50%);
  z-index: 15;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: min(calc(100% - 24px), 440px);
  padding: 8px 8px 8px 18px;
  border-radius: 999px;
  background: var(--surface);
  box-shadow: var(--shadow-lg);
}
.savebar-enter-active,
.savebar-leave-active {
  transition:
    transform 0.35s var(--ease-spring),
    opacity 0.25s;
}
.savebar-enter-from,
.savebar-leave-to {
  opacity: 0;
  transform: translate(-50%, 20px);
}
.swap-enter-active {
  transition:
    opacity 0.3s var(--ease-out),
    transform 0.3s var(--ease-out);
}
.swap-leave-active {
  transition: opacity 0.12s;
}
.swap-enter-from {
  opacity: 0;
  transform: translateX(20px);
}
.swap-leave-to {
  opacity: 0;
}
</style>

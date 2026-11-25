<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BodyFatCalc from '../components/BodyFatCalc.vue'
import BackupPanel from '../components/BackupPanel.vue'
import { getProfile, saveProfile } from '../db'
import { EQUIPMENT_OPTIONS, EXPERIENCE_OPTIONS, ProfileSchema, type Profile } from '../domain/profile'

const route = useRoute()
const router = useRouter()
const first = computed(() => route.query.first === '1')

const GOAL_PRESETS = ['Похудеть', 'Набор массы', 'Сушка', 'Рельеф и тонус', 'Здоровье и выносливость']
const HOME_EQUIPMENT = ['body only', 'pull-up bar', 'bench', 'dumbbell', 'kettlebells', 'bands', 'exercise ball', 'foam roll']
const GYM_EQUIPMENT = ['barbell', 'e-z curl bar', 'cable', 'machine', 'medicine ball']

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
const saved = ref(false)
const loaded = ref(false)

const str = (n: number | undefined) => (n === undefined ? '' : String(n).replace('.', ','))
const num = (s: string) => {
  if (!s.trim()) return undefined
  const n = Number(s.replace(',', '.').replace(/\s/g, ''))
  return Number.isFinite(n) ? n : NaN
}

getProfile().then((p) => {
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
})

watch(f, () => (saved.value = false))

function toggleEquipment(key: string) {
  if (key === 'body only') return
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

async function submit() {
  const candidate = {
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
  const r = ProfileSchema.safeParse(candidate)
  if (!r.success) {
    const e: Record<string, string> = {}
    for (const issue of r.error.issues) {
      const key = String(issue.path[0])
      if (e[key]) continue
      const value = (candidate as Record<string, unknown>)[key]
      e[key] =
        value === undefined
          ? 'Заполни это поле'
          : Number.isNaN(value)
            ? 'Нужно число'
            : key in FIELD_NAMES
              ? `${FIELD_NAMES[key]}: проверь значение`
              : issue.message
    }
    errors.value = e
    document.querySelector('.invalid')?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    return
  }
  errors.value = {}
  await saveProfile(r.data)
  if (first.value) router.replace({ name: 'plan-new' })
  else saved.value = true
}
</script>

<template>
  <main class="screen" :class="{ 'no-tabbar': first }">
    <header class="stack">
      <h1>{{ first ? 'О тебе' : 'Профиль' }}</h1>
      <p v-if="first" class="muted">Эти данные уйдут в запрос для Claude, чтобы план подходил именно тебе. Хранятся только на телефоне.</p>
    </header>

    <form v-if="loaded" class="stack form" novalidate @submit.prevent="submit">
      <section class="stack">
        <div class="field">
          <label for="p-name">Имя</label>
          <input id="p-name" v-model="f.name" class="input" :class="{ invalid: errors.name }" autocomplete="given-name" />
          <span v-if="errors.name" class="error">{{ errors.name }}</span>
        </div>

        <div class="field">
          <span class="label">Пол</span>
          <div class="chips" role="group" aria-label="Пол">
            <button type="button" class="chip" :aria-pressed="f.sex === 'male'" @click="f.sex = 'male'">Мужской</button>
            <button type="button" class="chip" :aria-pressed="f.sex === 'female'" @click="f.sex = 'female'">Женский</button>
          </div>
          <span class="hint">Нужен для формул калорий и процента жира.</span>
        </div>

        <div class="grid-3">
          <div class="field">
            <label for="p-year">Год рождения</label>
            <input id="p-year" v-model="f.birthYear" class="input" :class="{ invalid: errors.birthYear }" inputmode="numeric" placeholder="1996" />
          </div>
          <div class="field">
            <label for="p-h">Рост, см</label>
            <input id="p-h" v-model="f.heightCm" class="input" :class="{ invalid: errors.heightCm }" inputmode="decimal" />
          </div>
          <div class="field">
            <label for="p-w">Вес, кг</label>
            <input id="p-w" v-model="f.weightKg" class="input" :class="{ invalid: errors.weightKg }" inputmode="decimal" />
          </div>
        </div>
        <p v-for="k in ['birthYear', 'heightCm', 'weightKg']" v-show="errors[k]" :key="k" class="error small">{{ errors[k] }}</p>
      </section>

      <section class="stack">
        <h2>Цель</h2>
        <div class="chips">
          <button v-for="g in GOAL_PRESETS" :key="g" type="button" class="chip" :aria-pressed="f.goal === g" @click="f.goal = g">{{ g }}</button>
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

      <section class="stack">
        <h2>Тренировки</h2>
        <div class="field">
          <span class="label">Опыт</span>
          <div class="list">
            <button
              v-for="(label, key) in EXPERIENCE_OPTIONS"
              :key="key"
              type="button"
              class="list-item radio"
              :aria-pressed="f.experience === key"
              @click="f.experience = key"
            >
              <span class="dot" aria-hidden="true" />
              {{ label }}
            </button>
          </div>
        </div>

        <div class="field">
          <span class="label">Сколько раз в неделю готов заниматься</span>
          <div class="chips">
            <button v-for="n in 6" :key="n" type="button" class="chip num-chip" :aria-pressed="f.daysPerWeek === n" @click="f.daysPerWeek = n">{{ n }}</button>
          </div>
        </div>

        <div class="field">
          <span class="label">Длительность тренировки</span>
          <div class="chips">
            <button v-for="n in [20, 30, 45, 60, 90]" :key="n" type="button" class="chip" :aria-pressed="f.sessionMinutes === n" @click="f.sessionMinutes = n">
              {{ n }} мин
            </button>
          </div>
        </div>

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
              {{ EQUIPMENT_OPTIONS[k as keyof typeof EQUIPMENT_OPTIONS] }}
            </button>
          </div>
          <details class="more">
            <summary class="small">Зал</summary>
            <div class="chips">
              <button v-for="k in GYM_EQUIPMENT" :key="k" type="button" class="chip" :aria-pressed="f.equipment.includes(k)" @click="toggleEquipment(k)">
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

      <div class="actions">
        <button class="btn primary big block" type="submit">{{ first ? 'Дальше — получить план' : 'Сохранить' }}</button>
        <p v-if="saved" class="small muted center" role="status">Сохранено. Новые данные попадут в следующий запрос для Claude.</p>
      </div>
    </form>

    <template v-if="!first && loaded">
      <section class="stack">
        <h2>План</h2>
        <RouterLink class="btn block" :to="{ name: 'plan-new' }">Получить новый план</RouterLink>
      </section>
      <BackupPanel />
    </template>
  </main>
</template>

<style scoped>
.form {
  gap: 28px;
}
.grid-3 {
  display: grid;
  grid-template-columns: 1.1fr 1fr 1fr;
  gap: 10px;
}
.error {
  color: var(--danger);
}
.num-chip {
  min-width: 48px;
  font-family: var(--font-num);
  font-size: 18px;
  font-weight: 600;
}
.radio .dot {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 2px solid var(--line);
  flex: none;
}
.radio[aria-pressed='true'] .dot {
  border: 6px solid var(--accent);
}
.more summary {
  color: var(--accent);
  cursor: pointer;
  padding: 6px 0;
}
.more .chips {
  margin-top: 6px;
}
.chip:disabled {
  opacity: 1;
  cursor: default;
}
.center {
  text-align: center;
}
.actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>

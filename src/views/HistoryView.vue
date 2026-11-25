<script setup lang="ts">
import { computed, ref } from 'vue'
import BadgeMedal from '../components/BadgeMedal.vue'
import Icon from '../components/Icon.vue'
import IconBlob from '../components/IconBlob.vue'
import { toast } from '../composables/feedback'
import { useCountUp } from '../composables/useCountUp'
import { useActivePlan } from '../composables/usePlan'
import { db, useLive, type PlanRow, type SessionRow, type SetEntry } from '../db'
import { BADGES, earnedBadges, planStreak } from '../domain/achievements'
import { FEELINGS, plural } from '../domain/motivation'
import { addDays, getDay, isoDate, parseIsoDate, shortDate } from '../domain/schedule'
import { formatDuration } from '../domain/workout-flow'

const sessions = useLive<SessionRow[]>(() => db.sessions.where('status').equals('done').reverse().sortBy('startedAt'), [])
const sessionsLoaded = sessions.loaded
const plans = useLive<PlanRow[]>(() => db.plans.toArray(), [])
const planById = computed(() => new Map(plans.value.map((p) => [p.id!, p])))
const { row, done } = useActivePlan()

const today = isoDate()
const open = ref<number>()

// Неделя с понедельника
const mondayOf = (d: string) => addDays(d, -((parseIsoDate(d).getDay() + 6) % 7))
const weekStart = mondayOf(today)

const thisWeek = computed(() => {
  const list = sessions.value.filter((s) => s.date >= weekStart)
  return {
    count: list.length,
    minutes: Math.round(list.reduce((a, s) => a + s.durationSec, 0) / 60),
    kcal: list.reduce((a, s) => a + s.kcal, 0),
  }
})

const streak = computed(() => (row.value ? planStreak(row.value.plan, row.value.startDate, today, new Set(done.value.keys())) : 0))
const totalHours = computed(() => Math.round((sessions.value.reduce((a, s) => a + s.durationSec, 0) / 3600) * 10) / 10)

const streakShown = useCountUp(streak, 700)
const countShown = useCountUp(computed(() => sessions.value.length), 800)

/** Календарь активности: последние 5 недель, понедельник — первый столбец. */
const calendar = computed(() => {
  const byDate = new Map<string, number>()
  for (const s of sessions.value) byDate.set(s.date, (byDate.get(s.date) ?? 0) + s.durationSec)
  const start = addDays(weekStart, -28)
  return Array.from({ length: 35 }, (_, i) => {
    const date = addDays(start, i)
    const sec = byDate.get(date) ?? 0
    const level = sec === 0 ? 0 : sec < 15 * 60 ? 1 : sec < 35 * 60 ? 2 : 3
    return { date, level, future: date > today, isToday: date === today, n: parseIsoDate(date).getDate() }
  })
})
const activeDays = computed(() => calendar.value.filter((c) => c.level > 0).length)

const earned = computed(() => earnedBadges(sessions.value, plans.value, today))
const badges = computed(() => BADGES.map((b) => ({ ...b, got: earned.value.has(b.key) })))
function showBadge(b: (typeof badges.value)[number]) {
  toast(b.got ? `${b.title}: ${b.text}` : `Пока закрыто: ${b.text.toLowerCase()}`, { icon: b.got ? b.icon : 'lock' })
}

function title(s: SessionRow) {
  const p = planById.value.get(s.planId)
  return (p && getDay(p.plan, s)?.title) ?? `Неделя ${s.week}, день ${s.day}`
}
function exName(s: SessionRow, key: string) {
  return planById.value.get(s.planId)?.plan.exercises[key]?.nameRu ?? key
}

/** Подходы, сгруппированные по упражнениям, только основная часть. */
function grouped(s: SessionRow) {
  const m = new Map<string, SetEntry[]>()
  for (const e of s.entries) {
    if (e.blockKind !== 'main') continue
    const list = m.get(e.exercise) ?? []
    list.push(e)
    m.set(e.exercise, list)
  }
  return [...m.entries()]
}

function entryText(e: SetEntry) {
  if (e.skipped) return '—'
  const v = e.reps !== undefined ? `${e.reps}` : formatDuration(e.seconds ?? 0)
  return e.rpe ? `${v} (${e.rpe})` : v
}
</script>

<template>
  <main class="screen">
    <header class="page-head rise">
      <p class="eyebrow">Прогресс</p>
      <h1>{{ sessions.length ? 'Ты растёшь' : 'Всё впереди' }} <Icon :name="sessions.length ? 'trendUp' : 'sparkle'" :size="32" class="h-ico" /></h1>
    </header>

    <section class="hero-stats rise">
      <div class="hs streak-tile">
        <Icon name="flame" :size="26" class="hs-ico" />
        <span class="num hs-v">{{ streakShown }}</span>
        <span class="hs-l">{{ plural(streak, 'тренировка', 'тренировки', 'тренировок') }} подряд</span>
      </div>
      <div class="hs">
        <Icon name="dumbbell" :size="26" class="hs-ico" />
        <span class="num hs-v">{{ countShown }}</span>
        <span class="hs-l">всего</span>
      </div>
      <div class="hs">
        <Icon name="stopwatch" :size="26" class="hs-ico" />
        <span class="num hs-v">{{ String(totalHours).replace('.', ',') }}</span>
        <span class="hs-l">{{ plural(Math.floor(totalHours), 'час', 'часа', 'часов') }}</span>
      </div>
    </section>

    <section class="card stack rise">
      <div class="spread">
        <h2>На этой неделе</h2>
      </div>
      <dl class="week">
        <div>
          <dt>Тренировки</dt>
          <dd class="num">{{ thisWeek.count }}</dd>
        </div>
        <div>
          <dt>Минуты</dt>
          <dd class="num">{{ thisWeek.minutes }}</dd>
        </div>
        <div>
          <dt>Ккал</dt>
          <dd class="num">{{ thisWeek.kcal }}</dd>
        </div>
      </dl>
    </section>

    <section class="card stack rise">
      <div class="spread">
        <h2>Активность</h2>
        <span class="small muted">{{ activeDays }} {{ plural(activeDays, 'день', 'дня', 'дней') }} за 5 недель</span>
      </div>
      <div class="cal" role="img" :aria-label="`Тренировок за последние 5 недель: ${activeDays}`">
        <span v-for="d in ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']" :key="d" class="cal-wd">{{ d }}</span>
        <span
          v-for="c in calendar"
          :key="c.date"
          class="cal-cell"
          :class="[`l${c.level}`, { future: c.future, today: c.isToday }]"
          :title="shortDate(c.date)"
        >
          <span class="num">{{ c.n }}</span>
        </span>
      </div>
      <div class="legend tiny muted">
        меньше <span class="cal-cell l0" /><span class="cal-cell l1" /><span class="cal-cell l2" /><span class="cal-cell l3" /> больше
      </div>
    </section>

    <section class="stack rise">
      <div class="section-head">
        <h2>Достижения</h2>
        <span class="small muted">{{ earned.size }} из {{ BADGES.length }}</span>
      </div>
      <div class="badges">
        <button v-for="b in badges" :key="b.key" type="button" class="badge" :class="{ got: b.got }" @click="showBadge(b)">
          <BadgeMedal :icon="b.icon" :colors="b.colors" :got="b.got" :size="54" />
          <span class="b-title">{{ b.title }}</span>
        </button>
      </div>
    </section>

    <section class="stack">
      <div class="section-head"><h2>Журнал</h2></div>

      <div v-if="sessionsLoaded && !sessions.length" class="card pad-lg empty">
        <IconBlob icon="notebook" :size="88" />
        <p class="muted">Здесь появятся сделанные тренировки: время, калории, все подходы и твои заметки.</p>
        <RouterLink to="/" class="btn soft">К тренировке</RouterLink>
      </div>

      <div v-else class="list">
        <div v-for="s in sessions" :key="s.id" class="item">
          <button type="button" class="list-item" :aria-expanded="open === s.id" @click="open = open === s.id ? undefined : s.id">
            <span class="feel-ico" aria-hidden="true" :style="{ color: s.feeling ? FEELINGS[s.feeling - 1].color : 'var(--accent)' }">
              <Icon :name="s.feeling ? FEELINGS[s.feeling - 1].icon : 'dumbbell'" :size="26" />
            </span>
            <span class="grow">
              <span class="t">{{ title(s) }}</span><br />
              <span class="small muted">{{ shortDate(s.date) }}</span>
            </span>
            <span class="right small">
              <span class="num">{{ Math.max(1, Math.round(s.durationSec / 60)) }}</span> мин<br />
              <span class="muted">{{ s.kcal }} ккал</span>
            </span>
            <Icon name="chevron" :size="16" class="chev rot" :class="{ on: open === s.id }" />
          </button>
          <div v-if="open === s.id" class="details stack">
            <p v-if="s.feeling" class="small">Самочувствие: {{ FEELINGS[s.feeling - 1]?.label.toLowerCase() }}</p>
            <p v-if="s.note" class="quote small">«{{ s.note }}»</p>
            <table class="sets small">
              <tbody>
                <tr v-for="[key, list] in grouped(s)" :key="key">
                  <th scope="row">
                    {{ exName(s, key) }}
                    <span v-if="list.some((e) => e.pain)" class="pill danger tiny">боль</span>
                  </th>
                  <td class="num">{{ list.map(entryText).join(', ') }}</td>
                </tr>
              </tbody>
            </table>
            <p class="tiny muted">В скобках — тяжесть по шкале 1–10, прочерк — подход пропущен.</p>
          </div>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.hero-stats {
  display: grid;
  grid-template-columns: 1.2fr 1fr 1fr;
  gap: 8px;
}
.hs {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 14px 12px;
  border-radius: var(--r-lg);
  background: var(--surface);
  box-shadow: var(--shadow-sm);
}
.streak-tile {
  background: linear-gradient(150deg, var(--accent), var(--accent-2));
  color: var(--on-accent);
  box-shadow: var(--shadow-accent);
}
.h-ico {
  color: var(--accent);
  vertical-align: -4px;
}
.hs-ico {
  color: var(--accent);
}
.streak-tile .hs-ico {
  color: var(--on-accent);
}
.hs-v {
  font-size: 38px;
  font-weight: 700;
  line-height: 1;
  margin-top: 6px;
}
.hs-l {
  font-size: 12px;
  font-weight: 600;
  opacity: 0.8;
}

.week {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.week div {
  background: var(--surface-2);
  border-radius: var(--r);
  padding: 10px 12px;
}
.week dt {
  font-size: 12px;
  color: var(--muted);
}
.week dd {
  margin: 0;
  font-size: 30px;
  font-weight: 700;
  line-height: 1.1;
}

.cal {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 6px;
}
.cal-wd {
  font-size: 11px;
  font-weight: 600;
  color: var(--faint);
  text-align: center;
  text-transform: uppercase;
}
.cal-cell {
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  border-radius: 10px;
  background: var(--surface-2);
  font-size: 13px;
  color: var(--faint);
}
.cal-cell.l1 {
  background: color-mix(in srgb, var(--accent) 35%, var(--surface-2));
  color: var(--ink);
}
.cal-cell.l2 {
  background: color-mix(in srgb, var(--accent) 65%, var(--surface-2));
  color: var(--on-accent);
}
.cal-cell.l3 {
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  color: var(--on-accent);
}
.cal-cell.future {
  background: transparent;
  opacity: 0.5;
}
.cal-cell.today {
  box-shadow: 0 0 0 2px var(--accent);
}
.legend {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
}
.legend .cal-cell {
  width: 14px;
  border-radius: 4px;
}

.badges {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}
.badge {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 12px 4px 10px;
  border: 0;
  border-radius: var(--r-lg);
  background: var(--surface);
  box-shadow: var(--shadow-sm);
  color: var(--muted);
  font: inherit;
  cursor: pointer;
  transition: transform 0.2s var(--ease-spring);
}
.badge:active {
  transform: scale(0.92);
}
.badge.got {
  color: var(--ink);
}
.b-title {
  font-size: 11px;
  font-weight: 600;
  line-height: 1.2;
  text-align: center;
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
}
.feel-ico {
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: color-mix(in srgb, currentColor 14%, var(--surface));
  flex: none;
}
.grow {
  flex: 1;
  min-width: 0;
}
.t {
  font-weight: 600;
}
.right {
  text-align: right;
  white-space: nowrap;
}
.right .num {
  font-size: 18px;
  font-weight: 600;
}
.rot {
  transition: transform 0.25s var(--ease-out);
}
.rot.on {
  transform: rotate(90deg);
}
.details {
  padding: 0 16px 16px;
  gap: 8px;
  animation: rise 0.3s var(--ease-out);
}
.quote {
  padding: 8px 12px;
  border-left: 3px solid var(--accent);
  background: var(--accent-soft);
  border-radius: 0 var(--r-sm) var(--r-sm) 0;
}
.sets {
  border-collapse: collapse;
  width: 100%;
}
.sets th {
  text-align: left;
  font-weight: 500;
  padding: 6px 8px 6px 0;
  vertical-align: top;
}
.sets td {
  padding: 6px 0;
  font-size: 16px;
  text-align: right;
  white-space: nowrap;
}
.sets tr + tr {
  border-top: 1px solid var(--line);
}
</style>

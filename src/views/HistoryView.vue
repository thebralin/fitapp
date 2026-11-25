<script setup lang="ts">
import { computed, ref } from 'vue'
import { db, useLive, type PlanRow, type SessionRow, type SetEntry } from '../db'
import { addDays, getDay, isoDate, parseIsoDate, shortDate } from '../domain/schedule'
import { formatDuration } from '../domain/workout-flow'

const sessions = useLive<SessionRow[]>(() => db.sessions.where('status').equals('done').reverse().sortBy('startedAt'), [])
const sessionsLoaded = sessions.loaded
const plans = useLive<PlanRow[]>(() => db.plans.toArray(), [])
const planById = computed(() => new Map(plans.value.map((p) => [p.id!, p])))

const open = ref<number>()

// Неделя с понедельника
const weekStart = (() => {
  const t = isoDate()
  const wd = (parseIsoDate(t).getDay() + 6) % 7
  return addDays(t, -wd)
})()
const thisWeek = computed(() => {
  const list = sessions.value.filter((s) => s.date >= weekStart)
  return {
    count: list.length,
    minutes: Math.round(list.reduce((a, s) => a + s.durationSec, 0) / 60),
    kcal: list.reduce((a, s) => a + s.kcal, 0),
  }
})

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

const FEEL = ['', 'очень тяжело', 'тяжело', 'нормально', 'хорошо', 'отлично']
</script>

<template>
  <main class="screen">
    <h1>История</h1>

    <h2 class="small muted week-h">На этой неделе</h2>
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
        <dd class="num">≈{{ thisWeek.kcal }}</dd>
      </div>
    </dl>

    <p v-if="sessionsLoaded && !sessions.length" class="muted">Здесь появятся сделанные тренировки: время, калории и все подходы.</p>

    <div v-else class="list">
      <div v-for="s in sessions" :key="s.id" class="item">
        <button type="button" class="list-item spread" :aria-expanded="open === s.id" @click="open = open === s.id ? undefined : s.id">
          <span>
            <span class="t">{{ title(s) }}</span><br />
            <span class="small muted">{{ shortDate(s.date) }}</span>
          </span>
          <span class="right small">
            <span class="num">{{ Math.round(s.durationSec / 60) }}</span> мин<br />
            <span class="muted">≈{{ s.kcal }} ккал</span>
          </span>
        </button>
        <div v-if="open === s.id" class="details stack">
          <p v-if="s.feeling" class="small">Самочувствие: {{ FEEL[s.feeling] }}</p>
          <p v-if="s.note" class="small">«{{ s.note }}»</p>
          <table class="sets small">
            <tbody>
              <tr v-for="[key, list] in grouped(s)" :key="key">
                <th scope="row">
                  {{ exName(s, key) }}
                  <span v-if="list.some((e) => e.pain)" class="pain">боль</span>
                </th>
                <td class="num">{{ list.map(entryText).join(', ') }}</td>
              </tr>
            </tbody>
          </table>
          <p class="small muted">В скобках — тяжесть по шкале 1–10, прочерк — подход пропущен.</p>
        </div>
      </div>
    </div>
  </main>
</template>

<style scoped>
.week-h {
  margin-bottom: -12px;
  font-weight: 500;
}
.week {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.week div {
  background: var(--surface);
  border-radius: var(--r-lg);
  padding: 12px;
}
.week dt {
  font-size: 13px;
  color: var(--muted);
}
.week dd {
  margin: 0;
  font-size: 34px;
  font-weight: 700;
  line-height: 1.1;
}
.t {
  font-weight: 500;
}
.right {
  text-align: right;
}
.right .num {
  font-size: 18px;
  font-weight: 600;
}
.details {
  padding: 0 16px 16px;
  gap: 8px;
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
.pain {
  margin-left: 4px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 12px;
}
</style>

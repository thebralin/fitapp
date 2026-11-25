<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { navyBodyFat } from '../domain/bodyfat'
import type { Profile } from '../domain/profile'

const props = defineProps<{ sex: Profile['sex']; heightCm?: number }>()
const emit = defineEmits<{ use: [pct: number] }>()

const open = ref(false)
const m = reactive({ neck: '', waist: '', hip: '' })
const num = (s: string) => {
  const n = Number(s.replace(',', '.'))
  return s.trim() && Number.isFinite(n) && n > 0 ? n : undefined
}

const result = computed(() => {
  const neck = num(m.neck)
  const waist = num(m.waist)
  const hip = num(m.hip)
  if (!props.heightCm || !neck || !waist) return null
  if (props.sex === 'female' && !hip) return null
  return navyBodyFat(props.sex, props.heightCm, { neckCm: neck, waistCm: waist, hipCm: hip })
})
</script>

<template>
  <div class="bf">
    <button type="button" class="btn ghost" :aria-expanded="open" @click="open = !open">
      {{ open ? 'Скрыть калькулятор' : 'Посчитать по замерам сантиметром' }}
    </button>

    <div v-if="open" class="panel stack">
      <p class="small">
        Метод ВМС США: нужна только портновская лента. Погрешность около 3–4 %, но если мерить одинаково, динамика будет честной.
      </p>
      <ul class="guide small">
        <li>Мерь утром, до еды, стоя, мышцы расслаблены.</li>
        <li>Лента прилегает к коже, но не сдавливает её.</li>
        <li><b>Шея</b> — чуть ниже кадыка, лента слегка наклонена вперёд-вниз.</li>
        <li v-if="sex === 'male'"><b>Талия</b> — на уровне пупка, на спокойном выдохе, живот не втягивать.</li>
        <li v-else><b>Талия</b> — в самом узком месте, на спокойном выдохе.</li>
        <li v-if="sex === 'female'"><b>Бёдра</b> — по самой выступающей точке ягодиц.</li>
        <li>Сделай по 2–3 замера и возьми среднее.</li>
      </ul>
      <div class="grid-3">
        <div class="field">
          <label for="bf-neck">Шея, см</label>
          <input id="bf-neck" v-model="m.neck" class="input" inputmode="decimal" />
        </div>
        <div class="field">
          <label for="bf-waist">Талия, см</label>
          <input id="bf-waist" v-model="m.waist" class="input" inputmode="decimal" />
        </div>
        <div v-if="sex === 'female'" class="field">
          <label for="bf-hip">Бёдра, см</label>
          <input id="bf-hip" v-model="m.hip" class="input" inputmode="decimal" />
        </div>
      </div>
      <p v-if="!heightCm" class="small muted">Сначала укажи рост.</p>
      <div v-else-if="result !== null" class="spread">
        <p><span class="num big">≈ {{ String(result).replace('.', ',') }}%</span></p>
        <button type="button" class="btn primary" @click="emit('use', result)">Подставить</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bf {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}
.bf .panel {
  align-self: stretch;
  background: var(--surface-2);
}
.guide {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.grid-3 {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(90px, 1fr));
  gap: 10px;
}
.big {
  font-size: 30px;
  font-weight: 700;
}
</style>

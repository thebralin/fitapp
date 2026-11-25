<script setup lang="ts">
import Icon from '../components/Icon.vue'

const steps = [
  { icon: 'profile' as const, title: 'Расскажи о себе', text: 'Рост, вес, цель и ограничения. Данные хранятся только на этом компьютере.' },
  { icon: 'chat' as const, title: 'Получи план у Claude', text: 'Приложение соберёт запрос — скопируй его в чат и вставь ответ обратно.' },
  { icon: 'stopwatch' as const, title: 'Тренируйся по таймеру', text: 'Подходы, отдых и калории считаются сами. Серии, рекорды и достижения — тоже.' },
]
</script>

<template>
  <main class="screen no-tabbar welcome">
    <div class="art" aria-hidden="true">
      <div class="orb o1" />
      <div class="orb o2" />
      <div class="orb o3" />
      <div class="medal">
        <Icon name="dumbbell" :size="60" :stroke="2" />
      </div>
      <span class="float f1"><Icon name="flame" :size="24" /></span>
      <span class="float f2"><Icon name="bolt" :size="24" /></span>
      <span class="float f3"><Icon name="trophy" :size="24" /></span>
    </div>

    <header class="stack head">
      <p class="eyebrow">FitApp</p>
      <h1>Тренировки по плану, который подстраивается под тебя</h1>
    </header>

    <ol class="steps">
      <li v-for="s in steps" :key="s.title" class="rise">
        <span class="ico"><Icon :name="s.icon" :size="22" /></span>
        <span>
          <h3>{{ s.title }}</h3>
          <p class="small muted">{{ s.text }}</p>
        </span>
      </li>
    </ol>
    <RouterLink class="btn primary big block cta" :to="{ name: 'profile', query: { first: '1' } }">Начать <Icon name="rocket" :size="22" /></RouterLink>
  </main>
</template>

<style scoped>
.welcome {
  min-height: 100dvh;
  justify-content: flex-end;
  gap: 24px;
  overflow: hidden;
}
.art {
  position: relative;
  height: 240px;
  margin-bottom: auto;
  display: grid;
  place-items: center;
}
.orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(2px);
}
.o1 {
  width: 220px;
  height: 220px;
  background: radial-gradient(circle at 30% 30%, var(--accent), var(--accent-2));
  opacity: 0.22;
  animation: breathe 6s ease-in-out infinite;
}
.o2 {
  width: 160px;
  height: 160px;
  background: radial-gradient(circle at 30% 30%, var(--accent-2), var(--accent));
  opacity: 0.3;
  animation: breathe 6s ease-in-out -2s infinite;
}
.o3 {
  width: 300px;
  height: 300px;
  border: 2px dashed color-mix(in srgb, var(--accent) 30%, transparent);
  animation: spin 40s linear infinite;
}
.medal {
  position: relative;
  display: grid;
  place-items: center;
  width: 120px;
  height: 120px;
  background: linear-gradient(140deg, var(--accent), var(--accent-2));
  color: var(--on-accent);
  border-radius: 34%;
  box-shadow: var(--shadow-accent);
  animation: pop 0.8s var(--ease-spring) both;
}
.float {
  position: absolute;
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 15px;
  background: var(--surface);
  box-shadow: var(--shadow);
  animation: bob 4s ease-in-out infinite;
}
.f1 {
  color: #f97316;
}
.f2 {
  color: #eab308;
}
.f3 {
  color: var(--accent);
}
.f1 {
  top: 24px;
  left: 18%;
}
.f2 {
  top: 40px;
  right: 16%;
  animation-delay: -1.3s;
}
.f3 {
  bottom: 18px;
  right: 26%;
  animation-delay: -2.6s;
}
@keyframes breathe {
  0%,
  100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.12);
  }
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
@keyframes bob {
  0%,
  100% {
    transform: translateY(0) rotate(-6deg);
  }
  50% {
    transform: translateY(-10px) rotate(6deg);
  }
}
.head h1 {
  font-size: 40px;
  line-height: 1.02;
}
.steps {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.steps li {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 14px;
  border-radius: var(--r-lg);
  background: var(--surface);
  box-shadow: var(--shadow-sm);
}
.ico {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  flex: none;
  border-radius: 14px;
  background: var(--accent-soft);
  color: var(--accent);
}
.cta {
  margin-top: 4px;
}
</style>

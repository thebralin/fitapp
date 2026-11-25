<script setup lang="ts">
const steps = [
  { title: 'Расскажи о себе', text: 'Рост, вес, цель и ограничения. Данные хранятся только на этом телефоне.' },
  { title: 'Получи план у Claude', text: 'Приложение соберёт запрос — скопируй его в чат и вставь ответ обратно.' },
  { title: 'Тренируйся по таймеру', text: 'Подходы, отдых и калории считаются сами. Через месяц план подстраивается под твою статистику.' },
]
</script>

<template>
  <main class="screen no-tabbar welcome">
    <div class="mark num" aria-hidden="true">4×7</div>
    <h1>Тренировки по плану, который подстраивается под тебя</h1>
    <ol class="steps">
      <li v-for="s in steps" :key="s.title">
        <h3>{{ s.title }}</h3>
        <p class="muted">{{ s.text }}</p>
      </li>
    </ol>
    <RouterLink class="btn primary big block" :to="{ name: 'profile', query: { first: '1' } }">Заполнить профиль</RouterLink>
  </main>
</template>

<style scoped>
.welcome {
  min-height: 100dvh;
  justify-content: flex-end;
  gap: 28px;
}
.mark {
  font-size: 120px;
  font-weight: 700;
  line-height: 0.85;
  color: var(--accent);
  letter-spacing: -0.02em;
}
.steps {
  margin: 0;
  padding: 0;
  list-style: none;
  counter-reset: s;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.steps li {
  counter-increment: s;
  display: grid;
  grid-template-columns: 32px 1fr;
  column-gap: 12px;
}
.steps li::before {
  content: counter(s);
  grid-row: span 2;
  font-family: var(--font-num);
  font-weight: 700;
  font-size: 26px;
  line-height: 1;
  color: var(--muted);
}
</style>

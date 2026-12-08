<script setup lang="ts">
// Support form (US-76.1, US-76.2, US-77.1, v1.1, T-68): 2 EUR, 5 EUR, 10 EUR presets + custom >= 2 EUR.
import { api, errorMessageKey } from '~/services/api'

const { t } = useI18n()
const PRESETS = [200, 500, 1000] as const
const selected = ref<number>(500)
const customEuros = ref('')
const badgeOptIn = ref(false)
const busy = ref(false)
const error = ref<string>()

const amountCents = computed(() => {
  if (customEuros.value.trim()) {
    const parsed = Number(customEuros.value.replace(',', '.'))
    return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0
  }
  return selected.value
})

function choosePreset(cents: number) {
  selected.value = cents
  customEuros.value = ''
  error.value = undefined
}

async function submit() {
  if (busy.value) return
  if (amountCents.value < 200) {
    error.value = 'donations.minError'
    return
  }
  busy.value = true
  error.value = undefined
  try {
    const res = await api.createDonation({ amountCents: amountCents.value, badgeOptIn: badgeOptIn.value })
    await navigateTo(res.checkoutUrl, { external: true })
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="support" aria-labelledby="support-title">
    <h1 id="support-title" class="title">{{ t('donations.title') }}</h1>
    <p class="subtitle">{{ t('donations.subtitle') }}</p>

    <form class="form" @submit.prevent="submit">
      <div class="presets">
        <UiButton
          v-for="cents in PRESETS"
          :key="cents"
          type="button"
          :variant="!customEuros && selected === cents ? 'primary' : 'secondary'"
          @click="choosePreset(cents)"
        >
          {{ cents / 100 }} €
        </UiButton>
      </div>

      <label class="field">
        <span>{{ t('donations.custom') }}</span>
        <input v-model="customEuros" type="text" inputmode="decimal" placeholder="2" class="input" />
      </label>

      <label class="checkbox">
        <input v-model="badgeOptIn" type="checkbox" />
        <span>{{ t('donations.badgeOptIn') }}</span>
      </label>

      <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
      <UiButton type="submit" :disabled="busy">{{ t('donations.submit') }}</UiButton>
    </form>
  </section>
</template>

<style scoped>
.support,
.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  align-items: flex-start;
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-3xl);
}

.subtitle {
  margin: 0;
  color: var(--color-text-muted);
}

.presets {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.input {
  min-height: var(--control-md);
  padding: 0 var(--space-3);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface-raised);
  color: var(--color-text);
}

.checkbox {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  min-height: var(--control-md);
}

.error {
  margin: 0;
  color: var(--color-danger);
}
</style>

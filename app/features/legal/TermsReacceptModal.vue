<script setup lang="ts">
// Terms re-acceptance prompt when a newer Terms version is active (US-74.3, v1.x, T-70).
import { api } from '~/services/api'

const props = defineProps<{ currentTermsVersion?: string | null; requiredVersion: string }>()
const emit = defineEmits<{ accepted: [version: string] }>()
const { t } = useI18n()
const localePath = useLocalePath()
const busy = ref(false)

const needsAccept = computed(
  () => Boolean(props.currentTermsVersion) && props.currentTermsVersion !== props.requiredVersion,
)

async function accept() {
  if (busy.value) return
  busy.value = true
  try {
    const res = await api.acceptTerms()
    emit('accepted', res.version)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section v-if="needsAccept" class="terms-prompt" role="region" aria-labelledby="terms-update-title">
    <h2 id="terms-update-title" class="title">{{ t('termsUpdate.title', { version: requiredVersion }) }}</h2>
    <p class="text">{{ t('termsUpdate.text') }}</p>
    <div class="actions">
      <UiButton :disabled="busy" @click="accept">{{ t('termsUpdate.accept') }}</UiButton>
      <UiButton :to="localePath('/settings')" variant="secondary">{{ t('termsUpdate.deleteAccount') }}</UiButton>
    </div>
  </section>
</template>

<style scoped>
.terms-prompt {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  border: var(--border-width) solid var(--color-gold);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-xl);
}

.text {
  margin: 0;
  color: var(--color-text-soft);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
</style>

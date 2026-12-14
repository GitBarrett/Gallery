<script setup lang="ts">
// Konami loot roll modal (US-80.1, US-80.2, v1.x, T-72): Need / Greed / Pass.
import { checkNewlyEarnedAchievements } from '~/features/achievements/useAchievementBanner'
import { useActiveSecret } from './useActiveSecret'
import { objectName } from './questText'
import { api } from '~/services/api'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
const { t, locale } = useI18n()
const { me } = await useMe()
const flags = useFeatureFlags()
const quest = useActiveSecret()
const lootName = computed(() => objectName(quest.value, locale.value))
const result = ref<'need' | 'greed' | 'pass'>()

async function roll(choice: 'need' | 'greed' | 'pass') {
  result.value = choice
  if (choice === 'need' && me.value) {
    await api.claimNinjaLooter().catch(() => {})
    void checkNewlyEarnedAchievements(me.value.id, Boolean(flags.value.achievements))
  }
}
</script>

<template>
  <div v-if="props.open" class="loot-overlay" role="dialog" aria-modal="true" :aria-label="t('easterEggs.lootTitle')">
    <div class="loot-card">
      <h2 class="title">{{ t('easterEggs.lootTitle') }}</h2>
      <p v-if="result === 'need'" class="won">
        {{ t('easterEggs.wonPrefix') }} <UiQuestWord>{{ lootName }}</UiQuestWord>
      </p>
      <div class="actions">
        <UiButton @click="roll('need')">{{ t('easterEggs.need') }}</UiButton>
        <UiButton variant="secondary" @click="roll('greed')">{{ t('easterEggs.greed') }}</UiButton>
        <UiButton variant="secondary" @click="emit('close')">{{ t('easterEggs.pass') }}</UiButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.loot-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal);
  display: grid;
  place-items: center;
  background: rgb(0 0 0 / 70%);
}

.loot-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-5);
  border: 2px solid var(--quality-legendary);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
}

.title {
  margin: 0;
  color: var(--quality-legendary);
  font-family: var(--font-display);
}

.won {
  margin: 0;
  color: var(--quality-legendary);
  font-weight: 600;
}

.actions {
  display: flex;
  gap: var(--space-2);
}
</style>

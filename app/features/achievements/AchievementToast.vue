<script setup lang="ts">
// In-game WoW-style loot/achievement toast frame with golden bevel, icon crest, and light-sheen sweep.
import { useAchievementBanner } from './useAchievementBanner'

const { t } = useI18n()
const { me } = await useMe()
const flags = useFeatureFlags()
const route = useRoute()
const { active, dismiss, check } = useAchievementBanner()

onMounted(() => {
  void check(me.value?.id, Boolean(flags.value.achievements))
})

watch(
  () => route.fullPath,
  () => {
    void check(me.value?.id, Boolean(flags.value.achievements))
  },
)
</script>

<template>
  <Transition name="achievement-pop">
    <aside
      v-if="active"
      :key="active.key"
      class="achievement-banner"
      role="status"
      aria-live="polite"
      :aria-label="t('achievements.earned')"
      @click="dismiss"
    >
      <div class="sheen" aria-hidden="true"></div>
      <div class="crest" aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
          <path d="M12 2l2.6 5.3 5.9.8-4.2 4.1 1 5.8L12 15.2 6.7 18l1-5.8-4.2-4.1 5.9-.8L12 2z" />
        </svg>
      </div>
      <div class="body">
        <p class="eyebrow">{{ t('achievements.earned') }}</p>
        <p class="name">{{ t(`achievements.items.${active.key}.title`) }}</p>
        <p class="desc">{{ t(`achievements.items.${active.key}.desc`) }}</p>
      </div>
      <div class="shield">
        <span class="pts">{{ active.points }}</span>
        <span class="pts-unit">{{ t('achievements.pts') }}</span>
      </div>
    </aside>
  </Transition>
</template>

<style scoped>
.achievement-banner {
  position: fixed;
  right: var(--space-4);
  bottom: var(--space-6);
  left: var(--space-4);
  z-index: var(--z-toast);
  display: flex;
  gap: var(--space-3);
  align-items: center;
  width: fit-content;
  min-width: 19rem;
  max-width: 28rem;
  margin: 0 auto;
  padding: var(--space-2-5) var(--space-3-5);
  overflow: hidden;
  border: 2px solid var(--color-gold);
  border-radius: var(--radius-sm);
  background: linear-gradient(180deg, var(--color-surface-raised), var(--color-surface));
  outline: 1px solid var(--color-border-subtle);
  outline-offset: -4px;
  box-shadow: var(--shadow-lg);
  cursor: pointer;
}

.sheen {
  position: absolute;
  inset: 0;
  background: linear-gradient(110deg, transparent 25%, rgb(255 232 150 / 28%) 50%, transparent 75%);
  transform: translateX(-120%);
  animation: achievement-sheen 1.1s ease-out 0.12s forwards;
  pointer-events: none;
}

.crest {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 2.75rem;
  height: 2.75rem;
  border: 2px solid var(--color-gold);
  border-radius: var(--radius-sm);
  background: radial-gradient(circle at 30% 30%, rgb(212 175 55 / 26%), var(--color-surface));
  color: var(--color-gold);
}

.body {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
  flex: 1;
}

.eyebrow {
  margin: 0;
  color: var(--color-gold);
  font-size: var(--text-xs);
  font-weight: var(--weight-semibold);
}

.name {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-base);
  font-weight: var(--weight-semibold);
}

.desc {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-xs);
}

.shield {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex-shrink: 0;
  padding: var(--space-1) var(--space-2);
  border: 1px solid var(--color-gold);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
}

.pts {
  color: var(--color-gold);
  font-family: var(--font-display);
  font-size: var(--text-base);
  font-weight: var(--weight-semibold);
  line-height: 1;
}

.pts-unit {
  color: var(--color-text-muted);
  font-size: var(--text-xs);
}

@keyframes achievement-sheen {
  from {
    transform: translateX(-120%);
  }

  to {
    transform: translateX(120%);
  }
}

.achievement-pop-enter-active,
.achievement-pop-leave-active {
  transition:
    opacity 0.28s ease,
    transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.achievement-pop-enter-from,
.achievement-pop-leave-to {
  opacity: 0;
  transform: translateY(1rem) scale(0.94);
}

@media (prefers-reduced-motion: reduce) {
  .sheen {
    display: none;
  }

  .achievement-pop-enter-active,
  .achievement-pop-leave-active {
    transition: none;
  }
}
</style>

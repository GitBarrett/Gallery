<script setup lang="ts">
// Faction of the member in the settings (T-57p): Alliance or Horde, saved on change; the upload form offers first the
// continent of its capital (Horde: Kalimdor, Alliance: Eastern Kingdoms).
import { FACTIONS, type Faction } from '~~/shared/domain/faction'
import { api, errorMessageKey } from '~/services/api'

const { t } = useI18n()
const faction = ref<Faction | null>()
const saved = ref(false)
const error = ref<string>()

onMounted(async () => {
  try {
    faction.value = (await api.account()).faction
  } catch (thrown) {
    error.value = t(errorMessageKey(thrown))
  }
})

async function choose(value: Faction) {
  saved.value = false
  error.value = undefined
  try {
    await api.updateMe({ faction: value })
    saved.value = true
  } catch (thrown) {
    error.value = t(errorMessageKey(thrown))
  }
}
</script>

<template>
  <section class="faction" aria-labelledby="faction-title">
    <h2 id="faction-title" class="title">{{ t('settings.faction.title') }}</h2>
    <fieldset v-if="faction !== undefined" class="set">
      <legend class="legend">{{ t('settings.faction.legend') }}</legend>
      <label v-for="option in FACTIONS" :key="option" class="option">
        <input v-model="faction" type="radio" name="faction" :value="option" class="radio" @change="choose(option)" />
        {{ t(`settings.faction.${option}`) }}
      </label>
    </fieldset>
    <p v-if="saved" class="hint" role="status">{{ t('settings.faction.saved') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
.faction {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-xl);
}

.set {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-4);
  margin: 0;
  padding: 0;
  border: 0;
}

.legend {
  margin-bottom: var(--space-1-5);
  padding: 0;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.option {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--control-md);
  cursor: pointer;
}

.radio {
  width: 20px;
  height: 20px;
  margin: 0;
  accent-color: var(--color-accent);
}

.hint,
.error {
  margin: 0;
  font-size: var(--text-sm);
}

.hint {
  color: var(--color-text-faint);
}

.error {
  color: var(--color-danger);
}
</style>

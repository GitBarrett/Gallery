<script setup lang="ts">
// Zone field of the upload and edit forms (T-57o, US-11.2, US-11.3): the continent, then one of its zones; « Other
// zone » types a zone of another continent or one not listed, with the dictionary's suggestions (it will be reviewed).
// The model stays the zone's name: the form reads it with useZoneSuggestions (dictionary zone or free zone).
// T-57p: the zone list is always shown; `start` (upload form: the continent of the member's faction) preselects a
// continent and its first zone, in alphabetical order, when no zone is given yet.
import type { ZoneSuggestResponse, ZonesResponse } from '~~/shared/contracts/catalog'
import { useListedZones } from './useZoneSuggestions'

type Zone = ZoneSuggestResponse['zones'][number]
type Continent = ZonesResponse['zones'][number]['continent']
type Choice = '' | Continent | 'other'

const zone = defineModel<string>({ required: true })
const props = defineProps<{ suggestions: Zone[]; error?: string; start?: Continent }>()
const { t, locale } = useI18n()
const id = useId()
const nameOf = (z: Zone) => (locale.value === 'fr' ? z.nameFr : z.nameEn)

const listed = useListedZones()
const continent = ref<Choice>('')
const named = (text: string) =>
  listed.value.find((z) => [z.nameEn, z.nameFr].some((n) => n.toLowerCase() === text.trim().toLowerCase()))

// A capture being edited: its zone's continent, or « Other zone » with the name typed; a new one: the starting continent
watch(
  [listed, zone, () => props.start],
  () => {
    if (continent.value || !listed.value.length) return
    if (zone.value.trim()) continent.value = named(zone.value)?.continent ?? 'other'
    else if (props.start) pickContinent(props.start)
  },
  { immediate: true },
)

const ofContinent = computed(() =>
  listed.value
    .filter((z) => z.continent === continent.value)
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b), locale.value)),
)
const slug = computed({
  get: () => named(zone.value)?.slug ?? '',
  set: (value) => {
    const chosen = listed.value.find((z) => z.slug === value)
    zone.value = chosen ? nameOf(chosen) : ''
  },
})
function pickContinent(value: Choice) {
  continent.value = value
  const first = ofContinent.value[0] // empty for « Other zone » and no continent
  zone.value = first ? nameOf(first) : ''
}
</script>

<template>
  <fieldset class="zone">
    <legend class="label">{{ t('upload.fields.zone') }}</legend>
    <div class="row">
      <div class="field">
        <label :for="`${id}-continent`" class="sub">{{ t('upload.fields.continent') }}</label>
        <select
          :id="`${id}-continent`"
          :value="continent"
          class="select"
          @change="pickContinent(($event.target as HTMLSelectElement).value as Choice)"
        >
          <option value="">{{ t('upload.fields.continentPick') }}</option>
          <option value="kalimdor">{{ t('upload.continents.kalimdor') }}</option>
          <option value="eastern-kingdoms">{{ t('upload.continents.eastern-kingdoms') }}</option>
          <option value="other">{{ t('upload.continents.other') }}</option>
        </select>
      </div>
      <div v-if="continent !== 'other'" class="field">
        <label :for="`${id}-zone`" class="sub">{{ t('upload.fields.zone') }}</label>
        <select
          :id="`${id}-zone`"
          v-model="slug"
          class="select"
          :disabled="!continent"
          :aria-invalid="error ? 'true' : undefined"
          :aria-describedby="error ? `${id}-zone-error` : undefined"
        >
          <option value="">{{ t('upload.fields.zonePick') }}</option>
          <option v-for="z in ofContinent" :key="z.slug" :value="z.slug">{{ nameOf(z) }}</option>
        </select>
      </div>
      <UiInput
        v-else
        v-model="zone"
        :label="t('upload.fields.zoneOther')"
        :hint="t('upload.fields.zoneHint')"
        :list="`${id}-zones`"
        autocomplete="off"
        maxlength="100"
        :error="error"
      />
    </div>
    <p v-if="error && continent !== 'other'" :id="`${id}-zone-error`" class="error" role="alert">{{ error }}</p>
    <datalist :id="`${id}-zones`">
      <option v-for="z in suggestions" :key="z.slug" :value="nameOf(z)"></option>
    </datalist>
  </fieldset>
</template>

<style scoped>
.zone {
  display: flex;
  flex-direction: column;
  gap: var(--space-1-5);
  grid-column: 1 / -1;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.label {
  padding: 0;
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
}

.row {
  display: grid;
  gap: var(--space-4);
  align-items: start;
}

@media (width >= 768px) {
  .row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1-5);
}

.sub {
  color: var(--color-text-soft);
  font-size: var(--text-sm);
}

.select {
  height: var(--control-md);
  padding: 0 var(--space-2-5);
  padding-inline-end: var(--space-8); /* room for the arrow of base.css */
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-md);
  background-color: var(--color-surface-raised);
}

.error {
  margin: 0;
  color: var(--color-danger);
  font-size: var(--text-sm);
}
</style>

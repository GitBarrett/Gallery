<script setup lang="ts">
// Report button + modal (US-51.1, US-51.5): opens a reason/comment dialog for verified members,
// or invites visitors to sign in / use the legal notice contact address.
import { REPORT_REASONS, type ReportReason, type ReportTarget } from '~~/shared/domain/reports'
import { api, errorMessageKey } from '~/services/api'
import type { MeResponse } from '~~/shared/contracts/auth'

const props = withDefaults(
  defineProps<{ targetType: ReportTarget; targetId: string; own?: boolean; variant?: 'secondary' | 'ghost' }>(),
  { variant: 'ghost', own: false },
)

const { t } = useI18n()
const localePath = useLocalePath()
const track = useAnalytics()
const route = useRoute()
// The member that the layout loaded (`me`): read, not awaited, so the button stays a synchronous component that a
// comment added after the page load mounts at once (an awaited setup would suspend the page again)
const { data: me } = useNuxtData<MeResponse | null>('me')

const open = ref(false)
const reason = ref<ReportReason>('spam')
const comment = ref('')
const sending = ref(false)
const sent = ref(false)
const error = ref<string>()

function openModal() {
  sent.value = false
  error.value = undefined
  open.value = true
}

async function submit() {
  error.value = undefined
  sending.value = true
  try {
    await api.report({
      targetType: props.targetType,
      targetId: props.targetId,
      reason: reason.value,
      ...(comment.value.trim() ? { comment: comment.value.trim() } : {}),
    })
    track('report_submitted', { target: props.targetType })
    sent.value = true
    comment.value = ''
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <template v-if="!own">
    <UiButton :variant="variant" size="md" @click="openModal">{{ t('reports.button') }}</UiButton>
    <UiModal v-if="open" v-model:open="open" :title="t('reports.title')" :close-label="t('reports.close')">
      <div v-if="!me" class="visitor">
        <p class="text">{{ t('reports.visitorText') }}</p>
        <div class="links">
          <UiButton :to="`${localePath('/signin')}?redirect=${encodeURIComponent(route.fullPath)}`">
            {{ t('layout.signIn') }}
          </UiButton>
          <NuxtLink :to="localePath('/legal')">{{ t('layout.legalNotice') }}</NuxtLink>
        </div>
      </div>

      <p v-else-if="!me.emailVerified" class="text" role="status">
        {{ t('reports.verifyText') }}
        <NuxtLink :to="localePath('/verify-email')">{{ t('upload.verifyResend') }}</NuxtLink>
      </p>

      <div v-else-if="sent" class="done">
        <p class="text" role="status">{{ t('reports.sent') }}</p>
        <UiButton variant="secondary" @click="open = false">{{ t('reports.close') }}</UiButton>
      </div>

      <form v-else class="form" @submit.prevent="submit">
        <fieldset class="reasons">
          <legend class="legend">{{ t('reports.reasonLabel') }}</legend>
          <label v-for="r in REPORT_REASONS" :key="r" class="choice">
            <input v-model="reason" type="radio" name="report-reason" :value="r" />
            <span>{{ t(`reports.reasons.${r}`) }}</span>
          </label>
        </fieldset>
        <UiInput
          v-model="comment"
          multiline
          rows="3"
          maxlength="2000"
          :label="t('reports.commentLabel')"
          :placeholder="t('reports.commentPlaceholder')"
        />
        <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
        <UiButton type="submit" block :disabled="sending">{{ t('reports.submit') }}</UiButton>
      </form>
    </UiModal>
  </template>
</template>

<style scoped>
.visitor,
.done,
.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  align-items: center;
}

.text {
  margin: 0;
  color: var(--color-text-soft);
}

.reasons {
  display: flex;
  flex-direction: column;
  gap: var(--space-1-5);
  margin: 0;
  padding: 0;
  border: 0;
}

.legend {
  margin-bottom: var(--space-1-5);
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
}

.choice {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  min-height: var(--control-md);
  cursor: pointer;
}

.error {
  margin: 0;
  color: var(--color-danger);
  font-size: var(--text-sm);
}
</style>

<script setup lang="ts">
// Global bug report dialog (BugReport mockup, US-60), mounted in layouts/default.vue.
import BugReportForm from './BugReportForm.vue'

const { t } = useI18n()
const { open, closeModal } = useBugReportModal()
</script>

<template>
  <UiModal v-if="open" v-model:open="open" :title="t('feedback.title')" :close-label="t('feedback.close')">
    <BugReportForm in-modal @close="closeModal" />
  </UiModal>
</template>

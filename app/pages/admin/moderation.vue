<script setup lang="ts">
// Moderation queue (US-52.1): moderators and admins after the TOTP (the mfa-guard middleware leads the others to it).
import AdminNav from '~/features/admin/AdminNav.vue'
import ModerationQueue from '~/features/moderation/ModerationQueue.vue'
import UndoDecision from '~/features/moderation/UndoDecision.vue'

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
useHead({ title: () => t('moderation.title') })

const { me } = await useMe()
if (!me.value) await navigateTo({ path: localePath('/signin'), query: { redirect: route.fullPath } })
else if (me.value.role === 'user') await navigateTo(localePath('/'))
</script>

<template>
  <div v-if="me && me.role !== 'user'" class="page">
    <AdminNav />
    <ModerationQueue :admin="me.role === 'admin'" />
    <UndoDecision />
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
  max-width: 48rem;
  margin: 0 auto;
  padding: var(--space-6) var(--space-4);
}
</style>

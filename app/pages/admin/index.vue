<script setup lang="ts">
// Administration (US-55): staff whose session passed the TOTP (the mfa-guard middleware leads the others to it).
import StaffAccounts from '~/features/admin/StaffAccounts.vue'

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
useHead({ title: () => t('admin.title') })

const { me } = await useMe()
if (!me.value) await navigateTo({ path: localePath('/signin'), query: { redirect: route.fullPath } })
else if (me.value.role === 'user') await navigateTo(localePath('/'))
</script>

<template>
  <section v-if="me && me.role !== 'user'" class="admin" aria-labelledby="admin-title">
    <h1 id="admin-title" class="title">{{ t('admin.title') }}</h1>
    <p class="meta">{{ t('admin.signedInAs', { username: me.username, role: t(`admin.roles.${me.role}`) }) }}</p>
    <NuxtLink :to="localePath('/admin/moderation')">{{ t('admin.moderationLink') }}</NuxtLink>
    <NuxtLink v-if="me.role === 'admin'" :to="localePath('/admin/catalog')">{{ t('admin.catalogLink') }}</NuxtLink>
    <NuxtLink v-if="me.role === 'admin'" :to="localePath('/admin/settings')">{{ t('admin.settingsLink') }}</NuxtLink>
    <NuxtLink v-if="me.role === 'admin'" :to="localePath('/admin/audit')">{{ t('admin.auditLink') }}</NuxtLink>
    <NuxtLink v-if="me.role === 'admin'" :to="localePath('/admin/invites')">{{ t('admin.invitesLink') }}</NuxtLink>
    <NuxtLink v-if="me.role === 'admin'" :to="localePath('/admin/bug-reports')">{{
      t('admin.bugReportsLink')
    }}</NuxtLink>
    <StaffAccounts :my-id="me.id" :admin="me.role === 'admin'" />
  </section>
</template>

<style scoped>
.admin {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  max-width: 48rem;
  margin: 0 auto;
  padding: var(--space-6) var(--space-4);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
}

.meta {
  margin: 0;
  color: var(--color-text-soft);
}
</style>

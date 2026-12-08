<script setup lang="ts">
// Shared navigation bar across all /admin/* pages (acts as quick switcher + back to /admin hub).
const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
const { me } = await useMe()

const items = computed(() => {
  const list = [
    { path: '/admin', label: t('admin.title'), adminOnly: false },
    { path: '/admin/moderation', label: t('admin.moderationLink'), adminOnly: false },
    { path: '/admin/settings', label: t('admin.settingsLink'), adminOnly: true },
    { path: '/admin/catalog', label: t('admin.catalogLink'), adminOnly: true },
    { path: '/admin/contests', label: t('admin.contestsLink'), adminOnly: true },
    { path: '/admin/secrets', label: t('admin.secretsLink'), adminOnly: true },
    { path: '/admin/invites', label: t('admin.invitesLink'), adminOnly: true },
    { path: '/admin/bug-reports', label: t('admin.bugReportsLink'), adminOnly: true },
    { path: '/admin/audit', label: t('admin.auditLink'), adminOnly: true },
  ]
  const isAdmin = me.value?.role === 'admin'
  return list.filter((item) => !item.adminOnly || isAdmin)
})

function isActive(path: string): boolean {
  return route.path === localePath(path)
}
</script>

<template>
  <nav class="admin-nav" :aria-label="t('admin.title')">
    <NuxtLink
      v-for="item in items"
      :key="item.path"
      :to="localePath(item.path)"
      :class="['nav-link', { active: isActive(item.path) }]"
      :aria-current="isActive(item.path) ? 'page' : undefined"
    >
      {{ item.label }}
    </NuxtLink>
  </nav>
</template>

<style scoped>
.admin-nav {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-bottom: var(--space-5);
  padding-bottom: var(--space-3);
  border-bottom: var(--border-width) solid var(--color-border-subtle);
}

.nav-link {
  padding: var(--space-1-5) var(--space-3);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text-muted);
  font-size: var(--text-sm);
  text-decoration: none;
}

.nav-link:hover {
  color: var(--color-text);
}

.nav-link.active {
  border-color: var(--color-gold);
  background: var(--color-surface-raised);
  color: var(--color-gold);
  font-weight: var(--weight-semibold);
}
</style>

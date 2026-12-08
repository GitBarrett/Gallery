<script setup lang="ts">
// Catalogue of the administration (US-54, US-57.1): admins after the TOTP (the mfa-guard middleware leads them to it).
import AdminCatalog from '~/features/admin/AdminCatalog.vue'
import AdminNav from '~/features/admin/AdminNav.vue'

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
useHead({ title: () => t('adminCatalog.title') })

const { me } = await useMe()
if (!me.value) await navigateTo({ path: localePath('/signin'), query: { redirect: route.fullPath } })
else if (me.value.role !== 'admin') await navigateTo(localePath('/'))
</script>

<template>
  <div v-if="me && me.role === 'admin'" class="page">
    <AdminNav />
    <AdminCatalog />
  </div>
</template>

<style scoped>
.page {
  max-width: 48rem;
  margin: 0 auto;
  padding: var(--space-6) var(--space-4);
}
</style>

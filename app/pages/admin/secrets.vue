<script setup lang="ts">
// Secret quests admin (/admin/secrets, US-81.6, v1.x, T-74).
import AdminNav from '~/features/admin/AdminNav.vue'
import AdminSecrets from '~/features/admin/AdminSecrets.vue'

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
useHead({ title: () => t('secretsAdmin.title') })

const { me } = await useMe()
if (!me.value) await navigateTo({ path: localePath('/signin'), query: { redirect: route.fullPath } })
else if (me.value.role !== 'admin') throw createError({ statusCode: 403, statusMessage: 'Forbidden', fatal: true })
</script>

<template>
  <div v-if="me?.role === 'admin'" class="admin-page">
    <AdminNav />
    <AdminSecrets />
  </div>
</template>

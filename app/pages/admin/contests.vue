<script setup lang="ts">
// Admin contests (/admin/contests, US-40, US-46, v1.x, T-64a).
import AdminContests from '~/features/admin/AdminContests.vue'
import AdminNav from '~/features/admin/AdminNav.vue'

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
useHead({ title: () => t('contests.admin.title') })

const { me } = await useMe()
if (!me.value) await navigateTo({ path: localePath('/signin'), query: { redirect: route.fullPath } })
else if (me.value.role !== 'admin') throw createError({ statusCode: 403, statusMessage: 'Forbidden', fatal: true })
</script>

<template>
  <div v-if="me?.role === 'admin'" class="admin-page">
    <AdminNav />
    <AdminContests />
  </div>
</template>

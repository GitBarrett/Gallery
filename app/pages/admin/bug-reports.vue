<script setup lang="ts">
import AdminBugReports from '~/features/admin/AdminBugReports.vue'

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
useHead({ title: () => t('adminBugReports.title') })

const { me } = await useMe()
if (!me.value) await navigateTo({ path: localePath('/signin'), query: { redirect: route.fullPath } })
else if (me.value.role !== 'admin') await navigateTo(localePath('/'))
</script>

<template>
  <AdminBugReports v-if="me && me.role === 'admin'" />
</template>

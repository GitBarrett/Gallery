<script setup lang="ts">
import AdminSettings from '~/features/admin/AdminSettings.vue'

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
useHead({ title: () => t('adminSettings.title') })

const { me } = await useMe()
if (!me.value) await navigateTo({ path: localePath('/signin'), query: { redirect: route.fullPath } })
else if (me.value.role !== 'admin') await navigateTo(localePath('/'))
</script>

<template>
  <AdminSettings v-if="me && me.role === 'admin'" />
</template>

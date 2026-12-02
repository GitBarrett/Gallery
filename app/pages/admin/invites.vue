<script setup lang="ts">
import AdminInvites from '~/features/admin/AdminInvites.vue'

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
useHead({ title: () => t('adminInvites.title') })

const { me } = await useMe()
if (!me.value) await navigateTo({ path: localePath('/signin'), query: { redirect: route.fullPath } })
else if (me.value.role !== 'admin') await navigateTo(localePath('/'))
</script>

<template>
  <AdminInvites v-if="me && me.role === 'admin'" />
</template>

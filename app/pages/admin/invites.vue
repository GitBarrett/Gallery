<script setup lang="ts">
import AdminInvites from '~/features/admin/AdminInvites.vue'
import AdminNav from '~/features/admin/AdminNav.vue'

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
useHead({ title: () => t('adminInvites.title') })

const { me } = await useMe()
if (!me.value) await navigateTo({ path: localePath('/signin'), query: { redirect: route.fullPath } })
else if (me.value.role !== 'admin') await navigateTo(localePath('/'))
</script>

<template>
  <div v-if="me && me.role === 'admin'" class="admin-page">
    <AdminNav />
    <AdminInvites />
  </div>
</template>

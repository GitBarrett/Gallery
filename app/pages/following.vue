<script setup lang="ts">
// Following feed (/following, US-33.1, US-33.3, v1.x, T-60): gated by features.follows; visitors are sent to sign in.
import FollowingFeed from '~/features/social/FollowingFeed.vue'

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
useHead({ title: () => t('following.title') })

const settings = usePublicSettings()
const { me } = await useMe()
if (!settings.value?.features.follows) {
  throw createError({ statusCode: 404, statusMessage: 'Not found' })
}
if (!me.value) {
  await navigateTo({ path: localePath('/signin'), query: { redirect: route.fullPath } })
}
</script>

<template>
  <FollowingFeed v-if="me" />
</template>

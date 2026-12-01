<script setup lang="ts">
import AuthCard from '~/features/auth/AuthCard.vue'
import MfaChallengeForm from '~/features/auth/MfaChallengeForm.vue'

const { t } = useI18n()
const localePath = useLocalePath()
useHead({ title: () => t('auth.mfa.challengeTitle') })

const { me } = await useMe()
if (!me.value) await navigateTo(localePath('/signin'))
else if (me.value.mfaStatus === 'setup') await navigateTo(localePath('/mfa/setup'))
else if (me.value.mfaStatus !== 'challenge') await navigateTo(localePath('/'))
</script>

<template>
  <AuthCard aria-labelledby="mfa-challenge-title">
    <h1 id="mfa-challenge-title" class="visually-hidden">{{ t('auth.mfa.challengeTitle') }}</h1>
    <MfaChallengeForm />
  </AuthCard>
</template>

<script setup lang="ts">
import AuthCard from '~/features/auth/AuthCard.vue'
import MfaSetupForm from '~/features/auth/MfaSetupForm.vue'

const { t } = useI18n()
const localePath = useLocalePath()
useHead({ title: () => t('auth.mfa.setupTitle') })

const { me } = await useMe()
if (!me.value) await navigateTo(localePath('/signin'))
else if (me.value.mfaStatus === 'challenge') await navigateTo(localePath('/mfa/challenge'))
else if (me.value.mfaStatus !== 'setup') await navigateTo(localePath('/'))
</script>

<template>
  <AuthCard aria-labelledby="mfa-setup-title">
    <h1 id="mfa-setup-title" class="visually-hidden">{{ t('auth.mfa.setupTitle') }}</h1>
    <MfaSetupForm />
  </AuthCard>
</template>

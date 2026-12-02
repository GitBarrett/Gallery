<script setup lang="ts">
import AuthCard from '~/features/auth/AuthCard.vue'
import CancelDeletion from '~/features/auth/CancelDeletion.vue'

const { t } = useI18n()
useHead({ title: () => t('auth.cancelDeletion.title') })
</script>

<template>
  <AuthCard aria-labelledby="cancel-title">
    <CancelDeletion />
  </AuthCard>
</template>

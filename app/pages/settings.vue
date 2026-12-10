<script setup lang="ts">
// Account settings (/settings, to be designed: 07-design.md). Avatar (T-28b), username (T-16b), bio and language (T-17a), sign-out and
// devices (Q51), social networks (T-17d), email (T-17b), password (T-17c), linked accounts (T-17e), notifications (T-23b, Q69), the other settings with US-07 and US-09. A visitor is sent to sign in and comes back
// here (Q49).
import ChangeEmailForm from '~/features/auth/ChangeEmailForm.vue'
import ChangePasswordForm from '~/features/auth/ChangePasswordForm.vue'
import DataExportButton from '~/features/auth/DataExportButton.vue'
import DonationHistory from '~/features/donations/DonationHistory.vue'
import DeleteAccountForm from '~/features/auth/DeleteAccountForm.vue'
import LinkedAccounts from '~/features/auth/LinkedAccounts.vue'
import SessionList from '~/features/auth/SessionList.vue'
import SignoutButton from '~/features/auth/SignoutButton.vue'
import AvatarForm from '~/features/profile/AvatarForm.vue'
import FactionForm from '~/features/profile/FactionForm.vue'
import ProfileForm from '~/features/profile/ProfileForm.vue'
import SocialLinksForm from '~/features/profile/SocialLinksForm.vue'
import UsernameForm from '~/features/profile/UsernameForm.vue'
import { useProfile } from '~/features/profile/useProfile'
import NotificationPrefsForm from '~/features/notifications/NotificationPrefsForm.vue'

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
useHead({ title: () => t('settings.title') })
const { me } = await useMe()
const flags = useFeatureFlags()
if (!me.value) await navigateTo({ path: localePath('/signin'), query: { redirect: route.fullPath } })
const { profile } = await useProfile(computed(() => me.value?.username ?? ''))
const sessionsVersion = ref(0) // reloads the devices once the other ones are signed out (US-07.3)
</script>

<template>
  <section class="settings" aria-labelledby="settings-title">
    <h1 id="settings-title" class="title">{{ t('settings.title') }}</h1>
    <!-- Groups with an anchor: the account menu links to each one (AppHeader) -->
    <div id="profile" class="group">
      <AvatarForm v-if="me" :avatar-url="me.avatarUrl" :username="me.username" />
      <UsernameForm v-if="me" :username="me.username" />
      <ProfileForm v-if="me && profile" :username="me.username" :bio="profile.bio" />
      <FactionForm v-if="me" />
      <SocialLinksForm v-if="me" :username="me.username" />
    </div>
    <div id="account" class="group">
      <ChangeEmailForm v-if="me" />
      <ChangePasswordForm v-if="me" @changed="sessionsVersion++" />
      <LinkedAccounts v-if="me" />
    </div>
    <div id="notifications" class="group">
      <NotificationPrefsForm v-if="me" />
    </div>
    <div id="sessions" class="group">
      <SignoutButton />
      <SessionList :key="sessionsVersion" />
    </div>
    <div id="data" class="group">
      <DataExportButton v-if="me" />
      <DonationHistory v-if="me && flags.donations" />
    </div>
    <div id="delete" class="group">
      <DeleteAccountForm v-if="me" />
    </div>
  </section>
</template>

<style scoped>
.settings {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.group {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
}
</style>

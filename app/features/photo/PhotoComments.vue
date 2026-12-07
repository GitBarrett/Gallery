<script setup lang="ts">
// Comments of the photo page (US-31, Photo mockup): « Comments · N », the form of a verified member (a visitor is
// invited to sign in, an unverified member to verify, US-08.1), then the threads, newest first: each root comment
// and all its replies, oldest first, one level only (US-31.8, Q117). A reply to a reply joins the thread, starting
// with « @username ». Each comment: CommentEntry. A Turnstile check when the server asks (US-31.5).
import type { CommentItem } from '~~/shared/contracts/comments'
import { shownCount } from '~~/shared/domain/counters'
import TurnstileCheck from '~/features/auth/TurnstileCheck.vue'
import CommentEntry from './CommentEntry.vue'
import { useComments } from './useComments'

const props = defineProps<{ photoId: string; total: number; author: string }>()
const { t } = useI18n()
const route = useRoute()
const localePath = useLocalePath()
const { me } = await useMe()
const comments = await useComments(props.photoId, props.total)
const { items, count, done, busy, turnstile, error } = comments
const id = useId()
const draft = ref('')
const token = ref('')
/** The thread whose reply form is open, and its text. */
const replyingTo = ref<string>()
const reply = ref('')

const topCheck = ref<InstanceType<typeof TurnstileCheck>>()
const replyChecks = ref<Array<InstanceType<typeof TurnstileCheck>>>([])
const replyInputs = ref<HTMLTextAreaElement[]>([])
async function submit() {
  if (await comments.post(draft.value, token.value || undefined)) draft.value = ''
  topCheck.value?.reset() // a token is single use
}

async function submitReply() {
  if (await comments.post(reply.value, token.value || undefined, replyingTo.value)) {
    reply.value = ''
    replyingTo.value = undefined
  }
  replyChecks.value[0]?.reset()
}

// The check the server asked for is solved: the comment or the reply leaves on its own
watch(token, (solved) => {
  if (!solved || !turnstile.value || busy.value) return
  if (replyingTo.value && reply.value.trim()) void submitReply()
  else if (draft.value.trim()) void submit()
})

/** Opens the form of the thread; answering a reply starts with its author. */
function openReply(threadId: string, to: CommentItem) {
  replyingTo.value = threadId
  reply.value = to.id !== threadId && to.author ? `@${to.author.username} ` : ''
  void nextTick(() => replyInputs.value[0]?.focus())
}
</script>

<template>
  <section class="comments" :aria-labelledby="`${id}-title`">
    <h2 :id="`${id}-title`" class="title">
      {{ shownCount(count) ? t('comments.title', { count }) : t('comments.heading') }}
    </h2>

    <!-- T-57an, Photo mockup: the member's avatar beside the form -->
    <div v-if="me?.emailVerified" class="compose">
      <UiAvatar :src="me.avatarUrl" :name="me.username" class="compose-avatar" />
      <form class="form" @submit.prevent="submit">
        <label :for="`${id}-new`" class="visually-hidden">{{ t('comments.add') }}</label>
        <textarea
          :id="`${id}-new`"
          v-model="draft"
          rows="3"
          maxlength="1000"
          class="input"
          :placeholder="t('comments.placeholder')"
        ></textarea>
        <TurnstileCheck v-if="turnstile && !replyingTo" ref="topCheck" v-model="token" action="comment" />
        <div class="row">
          <span class="hint">{{ t('comments.hint') }}</span>
          <UiButton type="submit" :disabled="busy || !draft.trim()">{{ t('comments.post') }}</UiButton>
        </div>
      </form>
    </div>
    <p v-else-if="me" class="notice" role="status">
      {{ t('comments.verify') }}
      <NuxtLink :to="localePath('/verify-email')">{{ t('upload.verifyResend') }}</NuxtLink>
    </p>
    <p v-else class="notice">
      <NuxtLink :to="{ path: localePath('/signin'), query: { redirect: route.path } }">{{
        t('comments.signIn')
      }}</NuxtLink>
    </p>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>

    <p v-if="!items.length" class="empty">{{ t('comments.empty') }}</p>
    <ul v-else class="list">
      <li v-for="thread in items" :key="thread.id" class="thread">
        <CommentEntry
          :comment="thread"
          :comments="comments"
          :photo-author="author"
          @reply="openReply(thread.id, thread)"
        />
        <ul v-if="thread.replies.length" class="list replies" :aria-label="t('comments.replies')">
          <li v-for="answer in thread.replies" :key="answer.id">
            <CommentEntry
              :comment="answer"
              :comments="comments"
              :photo-author="author"
              @reply="openReply(thread.id, answer)"
            />
          </li>
        </ul>
        <form v-if="replyingTo === thread.id" class="form replies" @submit.prevent="submitReply">
          <label :for="`${id}-reply`" class="visually-hidden">{{ t('comments.replyLabel') }}</label>
          <textarea
            :id="`${id}-reply`"
            ref="replyInputs"
            v-model="reply"
            rows="2"
            maxlength="1000"
            class="input"
          ></textarea>
          <TurnstileCheck v-if="turnstile" ref="replyChecks" v-model="token" action="comment" />
          <div class="row">
            <UiButton variant="ghost" @click="replyingTo = undefined">{{ t('comments.cancel') }}</UiButton>
            <UiButton type="submit" :disabled="busy || !reply.trim()">{{ t('comments.reply') }}</UiButton>
          </div>
        </form>
      </li>
    </ul>
    <UiButton v-if="!done" variant="secondary" :disabled="busy" @click="comments.loadMore">
      {{ t('comments.more') }}
    </UiButton>
  </section>
</template>

<style scoped>
.comments,
.list,
.form,
.thread {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.compose {
  display: flex;
  gap: var(--space-3);
  align-items: flex-start;
}

.compose .form {
  flex: 1;
  min-width: 0;
}

.compose-avatar {
  width: 40px;
  height: 40px;
  border-width: 2px;
}

.thread {
  gap: var(--space-3);
}

/* One level of replies under their root comment: a line under its avatar, the replies in line with its text;
   `.list.replies` wins over `.list`, which empties the margins of every list */
.list.replies,
.form.replies {
  margin-left: var(--space-4);
  padding-left: var(--space-6);
  border-left: var(--border-width) solid var(--color-border-subtle);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-xl);
}

.input {
  width: 100%;
  padding: var(--space-2) var(--space-3);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  resize: vertical;
}

.input:focus-visible {
  box-shadow: var(--focus-ring);
}

.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: center;
  justify-content: space-between;
}

.hint,
.empty,
.notice {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

/* US-67.5: a touch target of 44 px */
.notice a {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-md);
}

.list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.error {
  margin: 0;
  color: var(--color-danger);
}
</style>

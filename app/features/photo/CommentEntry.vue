<script setup lang="ts">
// One comment of the photo page, root or reply (US-31, T-57y): as plain text (US-31.1); its author edits it for 15
// minutes (US-31.3), its author or the capture's deletes it (US-31.4); a heart likes the comment of another member
// (US-31.7); « Reply » opens the form of its thread (US-31.8). A deleted root kept for its replies: « [deleted] » only.
// T-57an (Photo mockup, Q122): a card, the avatar border and the name in the colour of the author's best capture.
import type { CommentItem } from '~~/shared/contracts/comments'
import { canEditComment } from '~~/shared/domain/comments'
import ReportButton from '~/features/moderation/ReportButton.vue'
import type { useComments } from './useComments'

const props = defineProps<{
  comment: CommentItem
  comments: Awaited<ReturnType<typeof useComments>>
  /** The author of the capture, who may delete any comment under it. */
  photoAuthor: string
}>()
const emit = defineEmits<{ reply: [] }>()
const { t, n, locale } = useI18n()
const route = useRoute()
const localePath = useLocalePath()
const { me } = await useMe()
const { busy } = props.comments
const id = useId()
const editing = ref(false)
const editText = ref('')

const when = (iso: string) =>
  new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
const same = (a: string, b?: string) => a.toLowerCase() === b?.toLowerCase()
const author = computed(() => props.comment.author?.username ?? '')
const mine = computed(() => same(author.value, me.value?.username))
const canDelete = computed(() => mine.value || same(props.photoAuthor, me.value?.username))
const canEdit = computed(() => mine.value && canEditComment(new Date(props.comment.createdAt), new Date()))

function startEdit() {
  editing.value = true
  editText.value = props.comment.body
}

async function save() {
  if (await props.comments.edit(props.comment.id, editText.value)) editing.value = false
}

async function like() {
  if (!me.value) return void (await navigateTo({ path: localePath('/signin'), query: { redirect: route.path } }))
  await props.comments.toggleLike(props.comment)
}
</script>

<template>
  <article v-if="comment.deleted" class="comment deleted">
    <p class="body">{{ t('comments.deleted') }}</p>
  </article>
  <article v-else class="comment" :style="{ '--tier': `var(--quality-${comment.author!.quality})` }">
    <UiAvatar :src="comment.author!.avatarUrl" :name="author" class="author-avatar" />
    <div class="content">
      <p class="meta">
        <NuxtLink :to="localePath(`/u/${author}`)" class="author">{{ author }}</NuxtLink>
        · <time :datetime="comment.createdAt">{{ when(comment.createdAt) }}</time>
        <span v-if="comment.editedAt"> · {{ t('comments.edited') }}</span>
      </p>
      <form v-if="editing" class="form" @submit.prevent="save">
        <label :for="`${id}-edit`" class="visually-hidden">{{ t('comments.editLabel') }}</label>
        <textarea :id="`${id}-edit`" v-model="editText" rows="3" maxlength="1000" class="input"></textarea>
        <div class="row">
          <UiButton variant="ghost" @click="editing = false">{{ t('comments.cancel') }}</UiButton>
          <UiButton type="submit" :disabled="busy">{{ t('comments.save') }}</UiButton>
        </div>
      </form>
      <p v-else class="body">{{ comment.body }}</p>
      <div v-if="!editing" class="actions">
        <UiButton
          variant="ghost"
          class="like"
          :class="{ liked: comment.liked }"
          :aria-pressed="comment.liked"
          :title="mine ? t('comments.likeOwn') : undefined"
          :disabled="busy || mine"
          @click="like"
        >
          <svg class="heart" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M16 27s-10-6-12.5-12A6.5 6.5 0 0 1 16 9a6.5 6.5 0 0 1 12.5 6C26 21 16 27 16 27Z" />
          </svg>
          <span class="visually-hidden">{{ t('comments.like') }}</span>
          <span v-if="comment.likes">{{ n(comment.likes) }}</span>
        </UiButton>
        <UiButton v-if="me?.emailVerified" variant="ghost" @click="emit('reply')">{{ t('comments.reply') }}</UiButton>
        <template v-if="canDelete">
          <UiButton v-if="canEdit" variant="ghost" @click="startEdit">{{ t('comments.edit') }}</UiButton>
          <UiButton variant="ghost" :disabled="busy" @click="comments.remove(comment.id)">
            {{ t('comments.delete') }}
          </UiButton>
        </template>
        <ReportButton target-type="comment" :target-id="comment.id" :own="mine" />
      </div>
    </div>
  </article>
</template>

<style scoped>
.comment {
  display: flex;
  gap: var(--space-3);
  padding: var(--space-3);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}

.author-avatar {
  width: 40px;
  height: 40px;
  border: 2px solid var(--tier);
}

.author {
  color: var(--tier);
  font-weight: var(--weight-semibold);
  text-decoration: none;
}

.content,
.form {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
}

.form {
  gap: var(--space-2);
}

.meta {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

/* US-67.5: a touch target of 44 px */
.meta a {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-md);
}

/* US-31.1: the text as written, its line breaks kept, long words cut */
.body {
  margin: 0;
  overflow-wrap: anywhere;
  white-space: pre-line;
}

.deleted .body {
  color: var(--color-text-muted);
  font-style: italic;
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

.row,
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: center;
}

.row {
  justify-content: space-between;
}

.heart {
  width: var(--space-4);
  height: var(--space-4);
  fill: none;
  stroke: currentcolor;
  stroke-width: 2.4;
}

.like.liked {
  color: var(--quality-legendary);
}

.like.liked .heart {
  fill: currentcolor;
}
</style>

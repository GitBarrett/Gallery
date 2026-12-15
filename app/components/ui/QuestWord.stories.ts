import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import QuestWord from './QuestWord.vue'

const meta: Meta<typeof QuestWord> = {
  title: 'UI/Atoms/QuestWord',
  component: QuestWord,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component: `**Role**: mark a word of a secret quest, the same way everywhere (US-81.8).

**When to use it**: a quest word in the terminal intro, the 404 page, a capture caption, the Konami window.

**Avoid**: italics, line breaks inside the word, HTML inside the word.

**Accessibility**: the star is decorative (\`aria-hidden\`); the word stays readable and selectable.`,
      },
    },
  },
}
export default meta
type Story = StoryObj<typeof QuestWord>

// Placeholder word: the real words of a quest are entered by the admin, never stored in the repository
export const Default: Story = { args: { default: 'Sample' } }

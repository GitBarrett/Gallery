import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import TreasureMap from './TreasureMap.vue'

const meta: Meta<typeof TreasureMap> = {
  title: 'UI/Atoms/TreasureMap',
  component: TreasureMap,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component: `**Role**: the 404 page's treasure map (US-81.11): a dotted path to an X, the place name beside it.

**When to use it**: the 404 page only.

**Avoid**: other error pages; any real place name in a story (use a placeholder).

**Accessibility**: the map is an image whose label names the place; the name is also readable text.`,
      },
    },
  },
}
export default meta
type Story = StoryObj<typeof TreasureMap>

// Placeholder name: the real place name is entered by the admin, never stored in the repository
export const Named: Story = { args: { landmark: 'Sample place' } }
export const Unnamed: Story = { args: { landmark: null } }

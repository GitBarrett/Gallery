// Shared state of the easter eggs (US-80.3, US-80.5): the logo dance and the AFK mode, read by the header and the
// tab title.
export function useEggState() {
  return {
    dancing: useState('eggs-dancing', () => false),
    afk: useState('eggs-afk', () => false),
  }
}

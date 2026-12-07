// CLI to seed secret quests in draft status from a local JSON file (US-81.6, T-74).
// Usage:
//   node scripts/seed-secrets.mjs --template > quests.local.json
//   DATABASE_URL=... IP_HASH_KEY_CURRENT=... node scripts/seed-secrets.mjs quests.local.json
import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import postgres from 'postgres'

export function normalizeSecretAnswer(raw) {
  return String(raw).normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')
}

export function hashSecretAnswer(answer, questId, secretKey) {
  const key = createHmac('sha256', secretKey).update(`secret-quest:${questId}`).digest()
  return createHmac('sha256', key).update(normalizeSecretAnswer(answer)).digest('hex')
}

export function parseQuestsInput(jsonText) {
  const parsed = JSON.parse(jsonText)
  if (!Array.isArray(parsed)) throw new Error('Expected a JSON array of quests')
  return parsed.map((q) => ({
    slug: String(q.slug),
    titleEn: String(q.titleEn),
    titleFr: String(q.titleFr),
    badgeKey: q.badgeKey ? String(q.badgeKey) : 'secret_keeper',
    steps: (q.steps ?? []).map((s) => ({
      stepOrder: Number(s.stepOrder),
      triggerType: s.triggerType ? String(s.triggerType) : 'text',
      requiredContext: s.requiredContext ? String(s.requiredContext) : null,
      answer: String(s.answer),
      clueEn: String(s.clueEn),
      clueFr: String(s.clueFr),
    })),
  }))
}

const TEMPLATE = [
  {
    slug: 'the-lost-shot',
    titleEn: 'The Lost Shot',
    titleFr: 'La Capture Perdue',
    badgeKey: 'secret_keeper',
    steps: [
      {
        stepOrder: 1,
        triggerType: 'text',
        answer: 'mrglglgl',
        clueEn: 'The photographer left Azeroth for a floating isle outside both continents.',
        clueFr: 'Le photographe a quitté Azeroth pour une île flottante hors des deux continents.',
      },
      {
        stepOrder: 2,
        triggerType: 'text',
        answer: 'zephras isle',
        clueEn: 'Repeat the ancient code on the Capture of the Week.',
        clueFr: 'Répétez le code ancien devant la Capture de la semaine.',
      },
      {
        stepOrder: 3,
        triggerType: 'text',
        answer: 'konami',
        clueEn: 'You found the Lost Shot! Your title is unlocked.',
        clueFr: 'Vous avez retrouvé la Capture Perdue ! Votre titre est débloqué.',
      },
    ],
  },
  {
    slug: 'uncharted-zone',
    titleEn: 'The Uncharted Zone',
    titleFr: 'La Zone Inexplorée',
    badgeKey: 'secret_keeper',
    steps: [
      {
        stepOrder: 1,
        triggerType: 'text',
        answer: 'hearthstone',
        clueEn: 'Which capture quality shines in the color of legends?',
        clueFr: 'Quelle qualité de capture brille de la couleur des légendes ?',
      },
      {
        stepOrder: 2,
        triggerType: 'text',
        answer: 'legendary',
        clueEn: 'Which battle cry opens a random capture in search?',
        clueFr: 'Quel cri de guerre ouvre une capture au hasard dans la recherche ?',
      },
      {
        stepOrder: 3,
        triggerType: 'text',
        answer: 'leeroy',
        clueEn: 'You mapped the Uncharted Zone!',
        clueFr: 'Vous avez cartographié la Zone Inexplorée !',
      },
    ],
  },
  {
    slug: 'oath-of-two-factions',
    titleEn: 'Oath of Two Factions',
    titleFr: 'Le Serment des Deux Factions',
    badgeKey: 'secret_keeper',
    steps: [
      {
        stepOrder: 1,
        triggerType: 'text',
        answer: '2004',
        clueEn: 'Which impatient paladin charges without waiting for the raid?',
        clueFr: 'Quel paladin impatient charge sans attendre le raid ?',
      },
      {
        stepOrder: 2,
        triggerType: 'text',
        answer: 'leeroy',
        clueEn: 'Name the floating isle outside Kalimdor and Eastern Kingdoms.',
        clueFr: "Nommez l'île flottante hors de Kalimdor et des Royaumes de l'Est.",
      },
      {
        stepOrder: 3,
        triggerType: 'text',
        answer: 'zephras isle',
        clueEn: 'Both factions salute your perseverance.',
        clueFr: 'Les deux factions saluent votre persévérance.',
      },
    ],
  },
]

async function upsertQuest(sql, secretKey, quest) {
  await sql`
    insert into secret_quests (slug, title_en, title_fr, badge_key, status)
    values (${quest.slug}, ${quest.titleEn}, ${quest.titleFr}, ${quest.badgeKey}, 'draft')
    on conflict (slug) do nothing`
  const [row] = await sql`select id from secret_quests where slug = ${quest.slug} limit 1`
  const questId = row.id

  for (const step of quest.steps) {
    const hmac = hashSecretAnswer(step.answer, questId, secretKey)
    await sql`
      insert into secret_steps (quest_id, step_order, trigger_type, required_context, answer_hmac, clue_en, clue_fr)
      values (${questId}, ${step.stepOrder}, ${step.triggerType}, ${step.requiredContext}, ${hmac}, ${step.clueEn}, ${step.clueFr})
      on conflict (quest_id, step_order) do update set
        trigger_type = excluded.trigger_type,
        required_context = excluded.required_context,
        answer_hmac = excluded.answer_hmac,
        clue_en = excluded.clue_en,
        clue_fr = excluded.clue_fr`
  }
  return questId
}

async function main() {
  const arg = process.argv[2]
  if (arg === '--template') {
    process.stdout.write(`${JSON.stringify(TEMPLATE, null, 2)}\n`)
    return
  }
  if (!arg) {
    throw new Error('Usage: node scripts/seed-secrets.mjs [--template | <quests.json>]')
  }
  const url = process.env.DATABASE_URL
  const secretKey = process.env.IP_HASH_KEY_CURRENT
  if (!url) throw new Error('DATABASE_URL is required')
  if (!secretKey) throw new Error('IP_HASH_KEY_CURRENT is required')

  const quests = parseQuestsInput(readFileSync(arg, 'utf8'))
  const sql = postgres(url, { max: 1, onnotice: () => {} })
  try {
    for (const q of quests) {
      const id = await upsertQuest(sql, secretKey, q)
      console.log(`Seeded draft quest "${q.slug}" (${id}) with ${q.steps.length} steps`)
    }
  } finally {
    await sql.end()
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  })
}

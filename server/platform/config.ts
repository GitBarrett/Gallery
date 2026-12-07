import { z } from 'zod'

// Variables validated at startup; each task adds its own (03-architecture.md § Configuration et secrets).
const schema = z
  .object({
    NUXT_PUBLIC_SITE_URL: z.url(),
    NUXT_FAKE_PROVIDERS: z.enum(['true', 'false']).default('false'),
    NUXT_DEPLOY_ENV: z.enum(['local', 'preview', 'production']).default('local'),
    // R2 object prefix of a preview in the shared ls-preview bucket (ADR-013); empty in production
    NUXT_R2_PREFIX: z
      .string()
      .regex(/^(pr-\d+\/)?$/)
      .default(''),
    // Public values read by Nuxt (runtimeConfig.public) and by the Sentry plugin; empty locally (T-03f)
    NUXT_PUBLIC_SENTRY_DSN: z.union([z.url(), z.literal('')]).optional(),
    NUXT_PUBLIC_CF_BEACON_TOKEN: z
      .string()
      .regex(/^([0-9a-f]{32})?$/)
      .optional(),
    NUXT_PUBLIC_POSTHOG_KEY: z
      .string()
      .regex(/^(phc_\w+)?$/)
      .optional(),
    // Secrets of the real providers, unused with fake providers. Optional at startup so that a missing one only
    // breaks its feature (Q42): the code that needs it fails without it.
    TURNSTILE_SECRET_KEY: z.string().min(1).optional(),
    RESEND_API_KEY: z.string().min(1).optional(),
    SIGHTENGINE_API_USER: z.string().trim().min(1).optional(),
    SIGHTENGINE_API_SECRET: z.string().trim().min(1).optional(),
    // Purge by URL of the edge cache (03 § Configuration): Cache Purge permission only; absent on previews
    CF_API_TOKEN_PURGE: z.string().trim().min(1).optional(),
    CF_ZONE_ID: z.string().trim().min(1).optional(),
    IP_HASH_KEY_CURRENT: z.string().min(32).optional(),
    CONTEST_IP_KEY: z.string().min(1).optional(),
    MFA_ENCRYPTION_KEY: z.string().min(32).optional(),
    NUXT_OAUTH_GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    NUXT_OAUTH_GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    NUXT_OAUTH_BATTLEDOTNET_CLIENT_ID: z.string().min(1).optional(),
    NUXT_OAUTH_BATTLEDOTNET_CLIENT_SECRET: z.string().min(1).optional(),
    // Presigned uploads (T-21): S3 token limited to the bucket; fake values sign the URLs of fake-provider runs.
    // Trimmed: a pasted secret often ends with a newline, which breaks the signature
    R2_ACCOUNT_ID: z
      .string()
      .regex(/^[0-9a-f]{32}$/)
      .optional(),
    R2_BUCKET: z.string().min(3).optional(),
    R2_ACCESS_KEY_ID: z.string().trim().min(1).optional(),
    R2_SECRET_ACCESS_KEY: z.string().trim().min(1).optional(),
    // Consent page of the fake OAuth providers: a test route, only on previews and in tests (ADR-013)
    NUXT_FAKE_OAUTH_CONSENT_URL: z.url().optional(),
    // GitHub App for bug reports (US-60, T-54b): optional at startup
    GITHUB_APP_ID: z.string().trim().min(1).optional(),
    GITHUB_APP_INSTALLATION_ID: z.string().trim().min(1).optional(),
    GITHUB_APP_PRIVATE_KEY: z.string().trim().min(1).optional(),
    GITHUB_FEEDBACK_REPO: z.string().trim().min(1).optional(),
  })
  .refine((env) => !(env.NUXT_DEPLOY_ENV === 'production' && env.NUXT_FAKE_PROVIDERS === 'true'), {
    path: ['NUXT_FAKE_PROVIDERS'],
    message: 'fake providers are forbidden in production',
  })

// shortcut: sending domain to set up with the site domain (Q24); until then Resend refuses other senders
export const EMAIL_FROM = 'Legendary Shots <noreply@legendaryshots.cc>'
// Rate limiting key of local runs and previews without the secret: their counters are throwaway
export const FAKE_IP_HASH_KEY = 'fake-providers-ip-hash-key-not-secret'

export interface Config {
  siteUrl: string
  fakeProviders: boolean
  deployEnv: 'local' | 'preview' | 'production'
  r2Prefix: string
  turnstileSecret?: string
  resendApiKey?: string
  sightengineApiUser?: string
  sightengineApiSecret?: string
  cfApiTokenPurge?: string
  cfZoneId?: string
  ipHashKey?: string
  contestIpKey?: string
  mfaKey?: string
  googleClientId?: string
  googleClientSecret?: string
  battlenetClientId?: string
  battlenetClientSecret?: string
  fakeOAuthConsentUrl?: string
  r2AccountId?: string
  r2Bucket?: string
  r2AccessKeyId?: string
  r2SecretAccessKey?: string
  githubAppId?: string
  githubAppInstallationId?: string
  githubAppPrivateKey?: string
  githubFeedbackRepo?: string
}

/** Reads a required secret at use time so missing optional env vars only fail their own feature (Q42). */
export function requiredSecret(value: string | undefined, name: string): string {
  if (!value) throw new Error(`${name} is not configured`)
  return value
}

/** Validates the environment; a missing or invalid variable fails the startup, without printing its value. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const parsed = schema.safeParse(env)
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))]
    throw new Error(`Invalid or missing configuration: ${names.join(', ')}`)
  }
  return {
    siteUrl: parsed.data.NUXT_PUBLIC_SITE_URL,
    fakeProviders: parsed.data.NUXT_FAKE_PROVIDERS === 'true',
    deployEnv: parsed.data.NUXT_DEPLOY_ENV,
    r2Prefix: parsed.data.NUXT_R2_PREFIX,
    turnstileSecret: parsed.data.TURNSTILE_SECRET_KEY,
    resendApiKey: parsed.data.RESEND_API_KEY,
    sightengineApiUser: parsed.data.SIGHTENGINE_API_USER,
    sightengineApiSecret: parsed.data.SIGHTENGINE_API_SECRET,
    cfApiTokenPurge: parsed.data.CF_API_TOKEN_PURGE,
    cfZoneId: parsed.data.CF_ZONE_ID,
    ipHashKey: parsed.data.IP_HASH_KEY_CURRENT,
    contestIpKey: parsed.data.CONTEST_IP_KEY,
    mfaKey: parsed.data.MFA_ENCRYPTION_KEY,
    googleClientId: parsed.data.NUXT_OAUTH_GOOGLE_CLIENT_ID,
    googleClientSecret: parsed.data.NUXT_OAUTH_GOOGLE_CLIENT_SECRET,
    battlenetClientId: parsed.data.NUXT_OAUTH_BATTLEDOTNET_CLIENT_ID,
    battlenetClientSecret: parsed.data.NUXT_OAUTH_BATTLEDOTNET_CLIENT_SECRET,
    fakeOAuthConsentUrl: parsed.data.NUXT_FAKE_OAUTH_CONSENT_URL,
    r2AccountId: parsed.data.R2_ACCOUNT_ID,
    r2Bucket: parsed.data.R2_BUCKET,
    r2AccessKeyId: parsed.data.R2_ACCESS_KEY_ID,
    r2SecretAccessKey: parsed.data.R2_SECRET_ACCESS_KEY,
    githubAppId: parsed.data.GITHUB_APP_ID,
    githubAppInstallationId: parsed.data.GITHUB_APP_INSTALLATION_ID,
    githubAppPrivateKey: parsed.data.GITHUB_APP_PRIVATE_KEY,
    githubFeedbackRepo: parsed.data.GITHUB_FEEDBACK_REPO,
  }
}

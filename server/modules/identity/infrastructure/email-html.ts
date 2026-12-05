import type { EmailMessage } from '../application/ports'

// Colours and fonts of app/assets/css/tokens.css, written out: an email client reads neither CSS variables nor
// style sheets, hence the inline styles (an email, not a page of the site: ADR-014 does not apply)
const C = {
  bg: '#0b0e14',
  card: '#151a25',
  border: '#2a3244',
  text: '#e6e9f0',
  soft: '#c3cad8',
  faint: '#8c95a8',
  accent: '#e8b54a',
  onAccent: '#14100a',
}
const BODY = "Inter, 'Segoe UI', Helvetica, Arial, sans-serif"
const DISPLAY = "Cinzel, Georgia, 'Times New Roman', serif"

const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const isLink = (line: string) => /^https:\/\/\S+$/.test(line.trim())

function paragraph(lines: string[], button: string) {
  return lines
    .map((line) =>
      isLink(line)
        ? `<p style="margin:24px 0 8px"><a href="${escape(line.trim())}" style="display:inline-block;padding:14px 28px;` +
          `border-radius:8px;background:${C.accent};color:${C.onAccent};font-weight:600;text-decoration:none">` +
          `${escape(button)}</a></p>` +
          `<p style="margin:0 0 16px;font-size:12px;color:${C.faint};word-break:break-all">${escape(line.trim())}</p>`
        : `<p style="margin:0 0 16px;line-height:1.6;color:${C.soft}">${escape(line)}</p>`,
    )
    .join('')
}

/**
 * HTML version of a transactional email (T-57s), built from its plain text so that both always say the same:
 * a paragraph per block, the link alone on its line as the gold button of the site, every text escaped (the
 * username and a ban reason are user text). The text version is still sent.
 */
export function emailHtml(message: EmailMessage, siteUrl: string): string {
  const button = message.button ?? (message.locale === 'fr' ? 'Ouvrir le lien' : 'Open the link')
  const blocks = message.text.split(/\n{2,}/).map((block) => paragraph(block.split('\n'), button))
  return (
    `<!doctype html><html lang="${message.locale ?? 'en'}"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark">` +
    `<title>${escape(message.subject)}</title></head>` +
    `<body style="margin:0;padding:0;background:${C.bg};font-family:${BODY};font-size:15px;color:${C.text}">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg}"><tr>` +
    `<td align="center" style="padding:32px 16px">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">` +
    `<tr><td align="center" style="padding-bottom:24px"><a href="${escape(siteUrl)}" style="text-decoration:none">` +
    `<img src="${escape(siteUrl)}/icons/icon-192.png" width="56" height="56" alt="" style="display:block;margin:0 auto 12px;border:0">` +
    `<span style="font-family:${DISPLAY};font-size:22px;letter-spacing:2px;color:${C.accent}">LEGENDARY SHOTS</span>` +
    `</a></td></tr>` +
    `<tr><td style="padding:32px;border:1px solid ${C.border};border-radius:12px;background:${C.card}">` +
    `<h1 style="margin:0 0 24px;font-family:${DISPLAY};font-size:20px;font-weight:700;color:${C.text}">` +
    `${escape(message.subject)}</h1>${blocks.join('')}</td></tr>` +
    `<tr><td align="center" style="padding-top:24px;font-size:12px;color:${C.faint}">` +
    `<a href="${escape(siteUrl)}" style="color:${C.faint}">${escape(new URL(siteUrl).host)}</a></td></tr>` +
    `</table></td></tr></table></body></html>`
  )
}

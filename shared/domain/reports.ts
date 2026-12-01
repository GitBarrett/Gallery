export const REPORT_TARGETS = ['photo', 'comment', 'profile'] as const
export type ReportTarget = (typeof REPORT_TARGETS)[number]

export const REPORT_REASONS = ['nudity', 'violence', 'hate', 'spam', 'copyright', 'personal_info', 'other'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]

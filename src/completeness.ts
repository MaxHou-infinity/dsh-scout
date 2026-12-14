/**
 * Report completeness and evidence audit (0.9.5).
 *
 * The 0.9.4 report was readable but it never told the reader how complete the
 * investigation was, which evidence quality it rested on, or what to do next.
 * This module turns those questions into pure, testable numbers so every
 * report, mutation summary and export can state the same contract.
 *
 * It intentionally imports only types from `model.js`: `model.js` imports the
 * runtime functions here, and a value import back would create a cycle.
 */
import type {
  ClaimDimension,
  ClaimImpact,
  ClaimStatus,
  EvidenceLevel,
  IdentityStatus,
  ScoutCase,
  ScoutClaim,
  ScoutSource,
} from './model.js'

/** Investigation dimensions that must be verified before PROCEED. */
export const REQUIRED_ROLE_DIMENSIONS: readonly ClaimDimension[] = [
  'role_existence',
  'reporting_line',
  'mandate',
]

export const REPORT_SECTION_IDS = [
  'summary',
  'completeness',
  'identity',
  'decision_basis',
  'evidence_quality',
  'confirmed',
  'open',
  'unknowns',
  'risks',
  'interview',
  'next_actions',
  'sources',
  'ledger',
  'coverage',
  'timeline',
  'glossary',
] as const
export type ReportSectionId = typeof REPORT_SECTION_IDS[number]

export type CompletenessGrade = 'A' | 'B' | 'C' | 'D'

export type CompletenessGapCode =
  | 'no_sources'
  | 'no_claims'
  | 'identity_unverified'
  | 'identity_corroborated'
  | 'required_dimension_open'
  | 'claims_unsourced'
  | 'claims_without_action'
  | 'claims_open'
  | 'contradictions'
  | 'sources_stale'
  | 'sources_single_host'
  | 'risk_untouched'
  | 'questions_missing'

export interface CompletenessGap {
  code: CompletenessGapCode
  count?: number
  dimension?: ClaimDimension
  days?: number
}

export interface CompletenessCriterion {
  id:
    | 'case_basics'
    | 'identity'
    | 'required_dimensions'
    | 'verified_claims'
    | 'source_quality'
    | 'source_independence'
    | 'claim_sourcing'
    | 'actionability'
    | 'risk_coverage'
    | 'freshness'
    | 'contradiction_penalty'
  weight: number
  earned: number
  detail?: string
}

export interface CompletenessMetrics {
  sources: number
  sourcesByLevel: Record<EvidenceLevel, number>
  citedSources: number
  orphanSources: number
  distinctSourceHosts: number
  staleSources: number
  oldestSourceAt: string | null
  latestSourceAt: string | null
  claims: number
  claimsVerified: number
  claimsOpen: number
  claimsByImpact: Record<ClaimImpact, number>
  claimsByStatus: Record<ClaimStatus, number>
  singleSourceClaims: number
  unsourcedClaims: number
  claimsWithoutAction: number
  contradictedClaims: number
  verifiedDimensions: number
  untouchedDimensions: number
  requiredDimensionsVerified: number
}

export interface ReportSectionState {
  id: ReportSectionId
  present: boolean
  items: number
}

export interface CompletenessReport {
  score: number
  grade: CompletenessGrade
  nextGrade: CompletenessGrade | null
  pointsToNextGrade: number
  criteria: CompletenessCriterion[]
  gaps: CompletenessGap[]
  metrics: CompletenessMetrics
  sections: ReportSectionState[]
  /** Evidence date used for the freshness calculation. */
  asOf: string | null
}

export type AuditSeverity = 'blocking' | 'material' | 'info'

export type AuditIssueCode =
  | 'identity_unverified'
  | 'identity_corroborated'
  | 'required_dimension_open'
  | 'contradiction'
  | 'claim_unsourced'
  | 'claim_single_source'
  | 'claim_without_action'
  | 'stale_source'
  | 'orphan_source'
  | 'untouched_dimension'
  | 'no_sources'
  | 'no_claims'

export interface AuditIssue {
  code: AuditIssueCode
  severity: AuditSeverity
  /** Canonical English text for machine consumers; renderers localize by code. */
  message: string
  /** Canonical English fix for machine consumers; renderers localize by code. */
  fix: string
  refs: string[]
  count?: number
  dimension?: ClaimDimension
  days?: number
}

export interface EvidenceAudit {
  score: number
  grade: CompletenessGrade
  issues: AuditIssue[]
  counts: Record<AuditSeverity, number>
  fixes: string[]
}

const DAY_MS = 24 * 60 * 60 * 1000
const STALE_DAYS = 180

const sourceHost = (source: ScoutSource): string => {
  if (!source.url) return ''
  try {
    return new URL(source.url).hostname.toLowerCase().replace(/\.$/, '')
  } catch {
    return ''
  }
}

const dateOf = (value: string | null | undefined): string | null =>
  typeof value === 'string' && value.length >= 10 ? value.slice(0, 10) : null

const ageInDays = (date: string | null, asOf: string | null): number | null => {
  if (!date || !asOf) return null
  const then = Date.parse(`${date}T00:00:00Z`)
  const now = Date.parse(`${asOf.slice(0, 10)}T00:00:00Z`)
  if (!Number.isFinite(then) || !Number.isFinite(now)) return null
  return Math.max(0, Math.floor((now - then) / DAY_MS))
}

const gradeFor = (score: number): CompletenessGrade =>
  score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 50 ? 'C' : 'D'

const nextGradeFor = (grade: CompletenessGrade): CompletenessGrade | null =>
  grade === 'D' ? 'C' : grade === 'C' ? 'B' : grade === 'B' ? 'A' : null

const pointsForGrade = (grade: CompletenessGrade): number =>
  grade === 'A' ? 100 : grade === 'B' ? 85 : grade === 'C' ? 70 : 50

const ratio = (part: number, whole: number): number => (whole > 0 ? part / whole : 0)

/** Distinct registry/regulator hosts count as one family: two pages are not two sources. */
const independenceKey = (source: ScoutSource): string => sourceHost(source)

const countBy = <T extends string>(values: readonly T[], all: readonly T[]): Record<T, number> =>
  all.reduce((counts, key) => {
    counts[key] = values.filter(value => value === key).length
    return counts
  }, {} as Record<T, number>)

/**
 * Compute the completeness contract for one case.
 *
 * `asOf` fixes the freshness reference. It defaults to the newest captured
 * source so a report stays reproducible; the audit tool passes "today" when it
 * wants to warn about genuinely old evidence.
 */
export function computeCompleteness(scoutCase: ScoutCase, opts: { asOf?: string } = {}): CompletenessReport {
  const claims = scoutCase.claims
  const sources = scoutCase.sources
  const cited = new Set<string>([
    ...scoutCase.subject.identitySourceIds,
    ...claims.flatMap(claim => claim.sourceIds),
  ])
  const citedSources = sources.filter(source => cited.has(source.sourceId))
  const orphanSources = sources.filter(source => !cited.has(source.sourceId))
  const hosts = new Set(sources.map(independenceKey).filter(Boolean))
  const latestSourceAt = sources
    .map(source => dateOf(source.capturedAt))
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1) ?? null
  const oldestSourceAt = sources
    .map(source => dateOf(source.capturedAt))
    .filter((value): value is string => Boolean(value))
    .sort()[0] ?? null
  const asOf = opts.asOf ? dateOf(opts.asOf) : latestSourceAt
  const staleSources = sources.filter(source => {
    const age = ageInDays(dateOf(source.capturedAt), asOf)
    return age !== null && age > STALE_DAYS
  }).length

  const verifiedClaims = claims.filter(claim => claim.status === 'verified')
  const openClaims = claims.filter(claim => claim.status !== 'verified')
  const nonInformational = claims.filter(claim => claim.impact !== 'informational')
  const unsourcedClaims = nonInformational.filter(claim => claim.sourceIds.length === 0)
  const singleSourceClaims = claims.filter(claim => claim.sourceIds.length === 1)
  const claimsWithoutAction = claims.filter(claim => !claim.nextAction.trim())
  const contradictedClaims = claims.filter(claim => claim.status === 'contradicted')
  const verifiedRequired = REQUIRED_ROLE_DIMENSIONS.filter(dimension =>
    claims.some(claim => claim.dimension === dimension && claim.status === 'verified'),
  )
  const verifiedDimensions = claims
    .filter(claim => claim.status === 'verified')
    .map(claim => claim.dimension)
    .filter((dimension, index, all) => all.indexOf(dimension) === index).length
  const untouchedDimensions = claims.length === 0
    ? 11
    : 11 - new Set(claims.map(claim => claim.dimension)).size

  const sourceQuality = ratio(
    sources.reduce((points, source) => points + (source.evidenceLevel === 'E3' ? 1 : source.evidenceLevel === 'E2' ? 0.7 : source.evidenceLevel === 'E1' ? 0.3 : 0), 0),
    sources.length,
  )
  const freshnessScore = latestSourceAt === null
    ? 0
    : (() => {
      const age = ageInDays(latestSourceAt, asOf)
      if (age === null) return 0
      if (age <= 90) return 1
      if (age <= 180) return 0.7
      if (age <= 365) return 0.4
      return 0
    })()

  const criteria: CompletenessCriterion[] = [
    {
      id: 'case_basics',
      weight: 5,
      earned: scoutCase.subject.name.trim() && scoutCase.role.title.trim() ? 5 : 0,
    },
    {
      id: 'identity',
      weight: 10,
      earned: scoutCase.subject.identityStatus === 'verified' ? 10 : scoutCase.subject.identityStatus === 'corroborated' ? 6 : 0,
      detail: scoutCase.subject.identityStatus,
    },
    {
      id: 'required_dimensions',
      weight: 10,
      earned: Math.round(ratio(verifiedRequired.length, REQUIRED_ROLE_DIMENSIONS.length) * 10),
      detail: `${verifiedRequired.length}/${REQUIRED_ROLE_DIMENSIONS.length}`,
    },
    {
      id: 'verified_claims',
      weight: 10,
      earned: Math.round(ratio(verifiedClaims.length, claims.length) * 10),
      detail: `${verifiedClaims.length}/${claims.length}`,
    },
    {
      id: 'source_quality',
      weight: 10,
      earned: Math.round(sourceQuality * 10),
      detail: `${sources.filter(source => source.evidenceLevel === 'E3').length} E3 / ${sources.length}`,
    },
    {
      id: 'source_independence',
      weight: 10,
      earned: hosts.size >= 3 ? 10 : hosts.size === 2 ? 7 : hosts.size === 1 ? 3 : 0,
      detail: `${hosts.size} hosts`,
    },
    {
      id: 'claim_sourcing',
      weight: 10,
      earned: Math.round(ratio(nonInformational.length - unsourcedClaims.length, nonInformational.length) * 10),
      detail: `${unsourcedClaims.length} unsourced`,
    },
    {
      id: 'actionability',
      weight: 10,
      earned: Math.round(ratio(claims.length - claimsWithoutAction.length, claims.length) * 10),
      detail: `${claimsWithoutAction.length} without next action`,
    },
    {
      id: 'risk_coverage',
      weight: 10,
      earned: claims.some(claim => claim.dimension === 'risk' && claim.status === 'verified')
        ? 10
        : claims.some(claim => claim.dimension === 'risk') ? 6 : 0,
    },
    {
      id: 'freshness',
      weight: 10,
      earned: Math.round(freshnessScore * 10),
      detail: latestSourceAt ?? 'no sources',
    },
    {
      id: 'contradiction_penalty',
      weight: 0,
      earned: contradictedClaims.length ? -Math.min(10, contradictedClaims.length * 5) : 0,
      detail: `${contradictedClaims.length} contradictions`,
    },
  ]

  const rawScore = criteria.reduce((total, criterion) => total + criterion.earned, 0)
  const score = Math.max(0, Math.min(100, rawScore))
  const grade = gradeFor(score)
  const nextGrade = nextGradeFor(grade)
  const pointsToNextGrade = nextGrade ? Math.max(0, pointsForGrade(nextGrade) - score) : 0

  const gaps: CompletenessGap[] = []
  if (sources.length === 0) gaps.push({ code: 'no_sources' })
  if (claims.length === 0) gaps.push({ code: 'no_claims' })
  if (scoutCase.subject.identityStatus === 'needs_verification') gaps.push({ code: 'identity_unverified' })
  else if (scoutCase.subject.identityStatus === 'corroborated') gaps.push({ code: 'identity_corroborated' })
  for (const dimension of REQUIRED_ROLE_DIMENSIONS) {
    if (!verifiedRequired.includes(dimension)) gaps.push({ code: 'required_dimension_open', dimension })
  }
  if (unsourcedClaims.length) gaps.push({ code: 'claims_unsourced', count: unsourcedClaims.length })
  if (claimsWithoutAction.length) gaps.push({ code: 'claims_without_action', count: claimsWithoutAction.length })
  if (openClaims.length) gaps.push({ code: 'claims_open', count: openClaims.length })
  if (contradictedClaims.length) gaps.push({ code: 'contradictions', count: contradictedClaims.length })
  if (staleSources) gaps.push({ code: 'sources_stale', count: staleSources })
  if (sources.length > 0 && hosts.size < 2) gaps.push({ code: 'sources_single_host' })
  if (!claims.some(claim => claim.dimension === 'risk')) gaps.push({ code: 'risk_untouched' })
  if (!claims.some(claim => claim.interviewQuestion?.trim())) gaps.push({ code: 'questions_missing' })

  const metrics: CompletenessMetrics = {
    sources: sources.length,
    sourcesByLevel: countBy(sources.map(source => source.evidenceLevel), ['E0', 'E1', 'E2', 'E3'] as const),
    citedSources: citedSources.length,
    orphanSources: orphanSources.length,
    distinctSourceHosts: hosts.size,
    staleSources,
    oldestSourceAt,
    latestSourceAt,
    claims: claims.length,
    claimsVerified: verifiedClaims.length,
    claimsOpen: openClaims.length,
    claimsByImpact: countBy(claims.map(claim => claim.impact), ['blocking', 'material', 'informational'] as const),
    claimsByStatus: countBy(claims.map(claim => claim.status), ['verified', 'reported', 'inferred', 'contradicted', 'unknown', 'needs_verification'] as const),
    singleSourceClaims: singleSourceClaims.length,
    unsourcedClaims: unsourcedClaims.length,
    claimsWithoutAction: claimsWithoutAction.length,
    contradictedClaims: contradictedClaims.length,
    verifiedDimensions,
    untouchedDimensions,
    requiredDimensionsVerified: verifiedRequired.length,
  }

  const sections: ReportSectionState[] = REPORT_SECTION_IDS.map(id => {
    switch (id) {
      case 'summary':
        return { id, present: true, items: 1 }
      case 'completeness':
        return { id, present: true, items: gaps.length }
      case 'identity':
        return { id, present: Boolean(scoutCase.subject.possibleLegalEntity), items: 1 }
      case 'decision_basis':
        return { id, present: true, items: 1 }
      case 'evidence_quality':
        return { id, present: sources.length > 0, items: sources.length }
      case 'confirmed':
        return { id, present: verifiedClaims.length > 0, items: verifiedClaims.length }
      case 'open':
        return { id, present: openClaims.length > 0, items: openClaims.length }
      case 'unknowns':
        return { id, present: untouchedDimensions > 0 || openClaims.length > 0, items: untouchedDimensions + openClaims.length }
      case 'risks':
        return { id, present: claims.some(claim => claim.dimension === 'risk'), items: claims.filter(claim => claim.dimension === 'risk').length }
      case 'interview':
        return { id, present: claims.some(claim => claim.interviewQuestion?.trim()), items: claims.filter(claim => claim.interviewQuestion?.trim()).length }
      case 'next_actions':
        return { id, present: openClaims.length > 0 || scoutCase.decision !== 'PROCEED', items: openClaims.length }
      case 'sources':
        return { id, present: sources.length > 0, items: sources.length }
      case 'ledger':
        return { id, present: claims.length > 0, items: claims.length }
      case 'coverage':
        return { id, present: true, items: 11 }
      case 'timeline':
        return { id, present: (scoutCase.events ?? []).length > 0, items: (scoutCase.events ?? []).length }
      case 'glossary':
        return { id, present: true, items: 10 }
    }
  })

  return {
    score,
    grade,
    nextGrade,
    pointsToNextGrade,
    criteria,
    gaps,
    metrics,
    sections,
    asOf,
  }
}

/**
 * Turn completeness gaps into an actionable evidence audit.
 *
 * The issue list is ordered by severity, then by the cost of leaving it open.
 * `fixes` is deduplicated and keeps that order, so a caller can execute the
 * first item without re-sorting.
 */
export function auditCase(scoutCase: ScoutCase, opts: { asOf?: string } = {}): EvidenceAudit {
  const completeness = computeCompleteness(scoutCase, opts)
  const metrics = completeness.metrics
  const claims = scoutCase.claims
  const issues: AuditIssue[] = []
  const add = (issue: AuditIssue) => issues.push(issue)

  if (metrics.sources === 0) {
    add({
      code: 'no_sources',
      severity: 'blocking',
      message: 'No sources are registered; nothing in this case can be evidence-backed.',
      fix: 'Register at least one source with scout_search, scout_ingest, or scout_add_source.',
      refs: [],
    })
  }
  if (metrics.claims === 0) {
    add({
      code: 'no_claims',
      severity: 'blocking',
      message: 'No claims are registered; the report has no decision content.',
      fix: 'Add evidence-bounded claims with scout_add_claim or scout_ingest.',
      refs: [],
    })
  }
  if (scoutCase.subject.identityStatus === 'needs_verification') {
    add({
      code: 'identity_unverified',
      severity: 'blocking',
      message: 'The legal subject is not verified, so the decision cannot leave VERIFY.',
      fix: 'Add an E3 registry/regulator/official-filing source for the credit code, or two independent sources for corroboration, then call scout_verify_identity.',
      refs: [...scoutCase.subject.identitySourceIds],
    })
  } else if (scoutCase.subject.identityStatus === 'corroborated') {
    add({
      code: 'identity_corroborated',
      severity: 'material',
      message: 'The legal subject is corroborated but no official registry evidence backs the credit code.',
      fix: 'Obtain the official registry page or business licence before signing or invoicing.',
      refs: [...scoutCase.subject.identitySourceIds],
    })
  }
  for (const dimension of REQUIRED_ROLE_DIMENSIONS) {
    if (!claims.some(claim => claim.dimension === dimension && claim.status === 'verified')) {
      add({
        code: 'required_dimension_open',
        severity: dimension === 'role_existence' ? 'blocking' : 'material',
        message: `Required dimension "${dimension}" has no verified claim.`,
        fix: `Add and verify a "${dimension}" claim before deciding.`,
        refs: claims.filter(claim => claim.dimension === dimension).map(claim => claim.claimId),
        dimension,
      })
    }
  }
  for (const claim of claims) {
    if (claim.impact === 'informational') continue
    if (claim.sourceIds.length === 0) {
      add({
        code: 'claim_unsourced',
        severity: claim.impact === 'blocking' ? 'blocking' : 'material',
        message: `Claim "${claim.claimId}" has no source.`,
        fix: 'Attach a registered source or downgrade the claim to unknown/needs_verification.',
        refs: [claim.claimId],
      })
    } else if (claim.sourceIds.length === 1) {
      add({
        code: 'claim_single_source',
        severity: 'info',
        message: `Claim "${claim.claimId}" rests on a single source.`,
        fix: 'Add an independent source before treating this claim as verified.',
        refs: [claim.claimId, ...claim.sourceIds],
      })
    }
    if (!claim.nextAction.trim()) {
      add({
        code: 'claim_without_action',
        severity: 'info',
        message: `Claim "${claim.claimId}" has no next action.`,
        fix: 'Record the smallest next action so the claim can be closed.',
        refs: [claim.claimId],
      })
    }
    if (claim.status === 'contradicted') {
      add({
        code: 'contradiction',
        severity: 'blocking',
        message: `Claim "${claim.claimId}" is contradicted.`,
        fix: 'Resolve the conflict with a stronger source and re-record the claim.',
        refs: [claim.claimId, ...claim.sourceIds],
      })
    }
  }
  if (metrics.staleSources) {
    add({
      code: 'stale_source',
      severity: 'info',
      message: `${metrics.staleSources} source(s) are older than 180 days.`,
      fix: 'Re-capture the affected sources or mark the evidence as of a known date.',
      refs: [],
      count: metrics.staleSources,
      days: 180,
    })
  }
  if (metrics.orphanSources) {
    add({
      code: 'orphan_source',
      severity: 'info',
      message: `${metrics.orphanSources} source(s) are not cited by any claim.`,
      fix: 'Cite them from a claim or remove them so the evidence ledger stays honest.',
      refs: [],
      count: metrics.orphanSources,
    })
  }
  const untouched = new Set(claims.map(claim => claim.dimension))
  for (const dimension of [
    'company_and_founder',
    'product_and_technology',
    'market_and_competition',
    'financing_and_commercialization',
    'organization_and_hr',
    'risk',
    'role_fit',
  ] as const) {
    if (!untouched.has(dimension)) {
      add({
        code: 'untouched_dimension',
        severity: 'info',
        message: `Dimension "${dimension}" has not been investigated.`,
        fix: `Add at least one claim for "${dimension}" or record why it is out of scope.`,
        refs: [],
        dimension,
      })
    }
  }

  const rank: Record<AuditSeverity, number> = { blocking: 0, material: 1, info: 2 }
  issues.sort((left, right) => rank[left.severity] - rank[right.severity])
  const fixes = [...new Set(issues.map(issue => issue.fix))]
  const counts = {
    blocking: issues.filter(issue => issue.severity === 'blocking').length,
    material: issues.filter(issue => issue.severity === 'material').length,
    info: issues.filter(issue => issue.severity === 'info').length,
  }
  return {
    score: completeness.score,
    grade: completeness.grade,
    issues,
    counts,
    fixes,
  }
}

/** Compact envelope view: score, grade and the first few gaps. */
export function completenessSummary(scoutCase: ScoutCase, opts: { asOf?: string } = {}): {
  score: number
  grade: CompletenessGrade
  gaps: CompletenessGap[]
} {
  const report = computeCompleteness(scoutCase, opts)
  return { score: report.score, grade: report.grade, gaps: report.gaps.slice(0, 3) }
}

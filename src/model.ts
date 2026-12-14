import {
  formatScoutString,
  normalizeScoutLanguage,
  scoutStrings,
} from './i18n.js'
import type { ScoutLanguage } from './i18n.js'
import {
  auditCase,
  computeCompleteness,
} from './completeness.js'
import type {
  AuditIssue,
  CompletenessGap,
  CompletenessReport,
  EvidenceAudit,
} from './completeness.js'

export {
  formatScoutString,
  isScoutLanguage,
  normalizeScoutLanguage,
  SCOUT_LANGUAGES,
  scoutStrings,
} from './i18n.js'
export type { ScoutLanguage, ScoutStrings } from './i18n.js'
export {
  auditCase,
  completenessSummary,
  computeCompleteness,
  REQUIRED_ROLE_DIMENSIONS,
  REPORT_SECTION_IDS,
} from './completeness.js'
export type {
  AuditIssue,
  AuditSeverity,
  CompletenessCriterion,
  CompletenessGap,
  CompletenessGapCode,
  CompletenessGrade,
  CompletenessMetrics,
  CompletenessReport,
  EvidenceAudit,
  ReportSectionId,
  ReportSectionState,
} from './completeness.js'

export const EVIDENCE_LEVELS = ['E0', 'E1', 'E2', 'E3'] as const
export type EvidenceLevel = typeof EVIDENCE_LEVELS[number]

export const CLAIM_STATUSES = [
  'verified',
  'reported',
  'inferred',
  'contradicted',
  'unknown',
  'needs_verification',
] as const
export type ClaimStatus = typeof CLAIM_STATUSES[number]

export const SOURCE_TYPES = [
  'company_registry',
  'regulator',
  'official_filing',
  'company_official',
  'job_posting',
  'independent_media',
  'public_database',
  'user_provided',
  'user_provided_historical_report',
  'other',
] as const
export type SourceType = typeof SOURCE_TYPES[number]

export const CLAIM_IMPACTS = ['blocking', 'material', 'informational'] as const
export type ClaimImpact = typeof CLAIM_IMPACTS[number]

export const CLAIM_DIMENSIONS = [
  'identity',
  'role_existence',
  'reporting_line',
  'mandate',
  'company_and_founder',
  'product_and_technology',
  'market_and_competition',
  'financing_and_commercialization',
  'organization_and_hr',
  'risk',
  'role_fit',
] as const
export type ClaimDimension = typeof CLAIM_DIMENSIONS[number]

export type Decision = 'PROCEED' | 'VERIFY' | 'STOP'

export const DECISION_REASON_CODES = [
  'identity',
  'unresolved',
  'missing_dimension',
  'proceed',
] as const
export type DecisionReasonCode = typeof DECISION_REASON_CODES[number]

export function isDecisionReasonCode(value: unknown): value is DecisionReasonCode {
  return typeof value === 'string' && (DECISION_REASON_CODES as readonly string[]).includes(value)
}

export const EVENT_TYPES = [
  'case_started',
  'source_added',
  'source_updated',
  'claim_added',
  'identity_verified',
  'claim_verified',
  'case_exported',
  'case_imported',
  'case_rehydrated',
] as const
export type ScoutEventType = typeof EVENT_TYPES[number]

export interface ScoutEvent {
  eventId: string
  type: ScoutEventType
  at: string
  detail: Record<string, unknown>
}

const IDENTITY_SOURCE_TYPES = new Set<SourceType>([
  'company_registry',
  'regulator',
  'official_filing',
])

const JOB_PLATFORM_HOST_HINTS = [
  'liepin.com',
  'zhipin.com',
  '51job.com',
  'zhaopin.com',
  'quanzhi.com',
  'nowcoder.com',
  'jobs.feishu.cn',
]

/** Product/app-store listings are first-party company statements, not media. */
const APP_STORE_HOST_HINTS = [
  'apps.apple.com',
  'play.google.com',
  'appgallery.huawei.com',
]

/** Public business-registry aggregators: independent data, never E3. */
const PUBLIC_DATABASE_HOST_HINTS = [
  'qixin.com',
  'qcc.com',
  'tianyancha.com',
  'qichamao.com',
  'likuso.com',
  'mingluji.com',
  '11467.com',
  '58.com',
  'shuidi.cn',
  'innohere.com',
  'patentguru.com',
  'aiqicha.baidu.com',
]

/** Query parameters that identify a campaign, not the document; dropped when deduping URLs. */
const TRACKING_QUERY_PARAMETERS = [
  'hmsr',
  'hmpl',
  'hmcu',
  'hmkw',
  'hmci',
  'spm',
  'from',
  'source',
  'ref',
  'share_token',
  'scene',
  'clicktime',
  'enterid',
  'suid',
  'share_source',
]

/** Default trusted authority host suffixes used by the E3 evidence policy. */
export const DEFAULT_AUTHORITY_HOST_SUFFIXES = [
  'gov',
  'gov.cn',
  'gov.uk',
  'gov.hk',
  'gov.au',
  'gc.ca',
  'brreg.no',
  'handelsregister.de',
  'hkexnews.hk',
  'sse.com.cn',
  'szse.cn',
  'neeq.com.cn',
] as const

/** Registrar/registry hostnames that map to company_registry rather than regulator. */
const REGISTRY_HOST_SUFFIXES = [
  'gsxt.gov.cn',
  'brreg.no',
  'handelsregister.de',
  'hkexnews.hk',
  'sse.com.cn',
  'szse.cn',
  'neeq.com.cn',
] as const

export interface ScoutSource {
  sourceId: string
  type: SourceType
  title: string
  url: string | null
  capturedAt: string | null
  evidenceLevel: EvidenceLevel
  status: string
  note?: string
}

export interface ScoutClaim {
  claimId: string
  text: string
  status: ClaimStatus
  evidenceLevel: EvidenceLevel
  dimension: ClaimDimension
  impact: ClaimImpact
  sourceIds: string[]
  nextAction: string
  confidenceNote: string
  /** Optional model-written interview question; the only claim field that feeds the question list. */
  interviewQuestion?: string
  history?: Array<{
    status: ClaimStatus
    evidenceLevel: EvidenceLevel
    sourceIds: string[]
    nextAction: string
    confidenceNote: string
  }>
}

/** The five identity fields a caller asserts when verifying the subject. */
export const IDENTITY_FIELDS = [
  'legalEntity',
  'registrationNumber',
  'registeredRegion',
  'legalRepresentative',
  'brandRelationship',
] as const
export type IdentityField = typeof IDENTITY_FIELDS[number]

/**
 * Identity confidence tiers.
 *
 * - `verified`: an E3 registry/regulator/official-filing source backs the
 *   registration number itself (the strongest claim a due-diligence tool can make).
 * - `corroborated`: no E3 registration evidence, but at least two independent
 *   sources cover every identity field consistently (typically 工商 aggregators).
 *   This is a *decision-useful* tier, never presented as official verification.
 * - `needs_verification`: anything weaker.
 */
export const IDENTITY_STATUSES = ['verified', 'corroborated', 'needs_verification'] as const
export type IdentityStatus = typeof IDENTITY_STATUSES[number]

export function isIdentityStatus(value: unknown): value is IdentityStatus {
  return typeof value === 'string' && (IDENTITY_STATUSES as readonly string[]).includes(value)
}

export interface ScoutCase {
  schemaVersion: 'dsh-scout.case.v0'
  caseId: string
  title: string
  language: string
  decisionObjective: string
  subject: {
    name: string
    possibleLegalEntity?: string
    registrationNumber?: string
    registeredRegion?: string
    legalRepresentative?: string
    brandRelationship?: string
    identitySourceIds: string[]
    identityStatus: IdentityStatus
    /** Optional per-field provenance: which sources support which identity field. */
    identityEvidence?: Partial<Record<IdentityField, string[]>>
  }
  role: {
    title: string
    location?: string
    fitQuestion: string
  }
  decision: Decision
  decisionReason: string
  /** Optional reason code for the decision; older exports omit it. */
  decisionReasonCode?: DecisionReasonCode
  sources: ScoutSource[]
  claims: ScoutClaim[]
  interviewQuestions: string[]
  events?: ScoutEvent[]
}

/**
 * Resolve the render language: an explicit option wins, then the case language,
 * then the `zh-CN` default. Unknown values always fall back to `zh-CN`.
 */
function reportLanguage(explicit: ScoutLanguage | undefined, fallback: unknown): ScoutLanguage {
  return normalizeScoutLanguage(explicit ?? fallback)
}

export function createCase(input: {
  caseId: string
  companyName: string
  roleTitle: string
  location?: string
  decisionObjective?: string
  language?: ScoutLanguage
}): ScoutCase {
  const language = normalizeScoutLanguage(input.language)
  const t = scoutStrings(language)
  const created: ScoutCase = {
    schemaVersion: 'dsh-scout.case.v0',
    caseId: input.caseId,
    title: `${input.companyName} — ${input.roleTitle}`,
    language,
    decisionObjective: input.decisionObjective ?? t.defaults.decisionObjective,
    subject: {
      name: input.companyName,
      identitySourceIds: [],
      identityStatus: 'needs_verification',
    },
    role: {
      title: input.roleTitle,
      location: input.location,
      fitQuestion: t.defaults.fitQuestion,
    },
    decision: 'VERIFY',
    decisionReason: '',
    sources: [],
    claims: [],
    events: [],
    interviewQuestions: [...t.defaults.interviewQuestions],
  }
  // A new case is already the canonical output of the decision function.
  // Keeping a separate "initial" wording here made a perfectly valid exported
  // case change its reason (and gain a reason code) after a cold-start
  // rehydrate. There is one wording per decision state, at creation and after
  // every recomputation alike.
  return decideCase(created, { language })
}

export function addSource(
  scoutCase: ScoutCase,
  source: ScoutSource,
  authoritySuffixes: readonly string[] = DEFAULT_AUTHORITY_HOST_SUFFIXES,
): ScoutCase {
  if (scoutCase.sources.some(item => item.sourceId === source.sourceId)) {
    throw new Error(`Duplicate source: ${source.sourceId}`)
  }
  if (
    source.evidenceLevel === 'E3'
    && (!IDENTITY_SOURCE_TYPES.has(source.type) || !isTrustedAuthorityUrl(source.url, authoritySuffixes))
  ) {
    throw new Error('E3 sources require a supported registry, regulator, or official filing HTTPS origin')
  }
  return { ...scoutCase, sources: [...scoutCase.sources, source] }
}

export function isTrustedAuthorityUrl(
  value: string | null,
  authoritySuffixes: readonly string[] = DEFAULT_AUTHORITY_HOST_SUFFIXES,
): boolean {
  if (!value) return false
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password) return false
    if (url.port && url.port !== '443') return false
    const hostname = url.hostname.toLowerCase().replace(/\.$/, '')
    return authoritySuffixes.some(suffix =>
      hostname === suffix || hostname.endsWith(`.${suffix}`),
    )
  } catch {
    return false
  }
}

/** Guess a source category from its URL when the caller did not provide one. */
export function inferSourceType(
  url: string | null,
  explicit?: SourceType,
  authoritySuffixes: readonly string[] = DEFAULT_AUTHORITY_HOST_SUFFIXES,
): { type: SourceType; inferred: boolean } {
  if (explicit && SOURCE_TYPES.includes(explicit)) return { type: explicit, inferred: false }
  if (url) {
    try {
      const hostname = new URL(url).hostname.toLowerCase().replace(/\.$/, '')
      const matches = (hint: string) => hostname === hint || hostname.endsWith(`.${hint}`)
      // Trusted authority origins (official registry/regulator) take priority.
      if (isTrustedAuthorityUrl(url, authoritySuffixes)) {
        const isRegistry = REGISTRY_HOST_SUFFIXES.some(suffix => hostname === suffix || hostname.endsWith(`.${suffix}`))
        return { type: isRegistry ? 'company_registry' : 'regulator', inferred: true }
      }
      // First-party product listings.
      if (APP_STORE_HOST_HINTS.some(matches)) {
        return { type: 'company_official', inferred: true }
      }
      // Exact host or subdomain match for known job platforms (no substring false positives).
      if (JOB_PLATFORM_HOST_HINTS.some(matches)) {
        return { type: 'job_posting', inferred: true }
      }
      if (PUBLIC_DATABASE_HOST_HINTS.some(matches)) {
        return { type: 'public_database', inferred: true }
      }
    } catch {
      // fall through to 'other'
    }
  }
  return { type: 'other', inferred: true }
}

/** Guess an evidence level from the URL and category when not provided explicitly. */
export function inferEvidenceLevel(
  url: string | null,
  type: SourceType,
  explicit?: EvidenceLevel,
  authoritySuffixes: readonly string[] = DEFAULT_AUTHORITY_HOST_SUFFIXES,
): { evidenceLevel: EvidenceLevel; inferred: boolean } {
  if (explicit && EVIDENCE_LEVELS.includes(explicit)) return { evidenceLevel: explicit, inferred: false }
  if (IDENTITY_SOURCE_TYPES.has(type) && isTrustedAuthorityUrl(url, authoritySuffixes)) {
    return { evidenceLevel: 'E3', inferred: true }
  }
  if (type === 'user_provided') {
    return { evidenceLevel: 'E1', inferred: true }
  }
  return { evidenceLevel: 'E2', inferred: true }
}

/**
 * Normalize a source URL for deduplication: trim, lowercase the host, drop a
 * trailing slash, the fragment, and known campaign/tracking query parameters.
 * Query parameters that can select the document itself (e.g. `?id=42`) are kept.
 * Empty or unparsable URLs return `undefined`.
 */
export function normalizeSourceUrl(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return undefined
  }
  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '')
  if (!hostname) return undefined
  const path = parsed.pathname.replace(/\/+$/, '')
  const port = parsed.port ? `:${parsed.port}` : ''
  const search = new URLSearchParams()
  const sorted = [...parsed.searchParams.entries()]
    .filter(([key]) => {
      const normalized = key.toLowerCase()
      return !normalized.startsWith('utm_') && !TRACKING_QUERY_PARAMETERS.includes(normalized)
    })
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
  for (const [key, entry] of sorted) search.append(key, entry)
  const query = search.toString()
  return `${parsed.protocol.toLowerCase()}//${hostname}${port}${path}${query ? `?${query}` : ''}`
}

/** Find a source by normalized URL (trim + trailing-slash + host case insensitive). */
export function findSourceByUrl(scoutCase: ScoutCase, url: string): ScoutSource | undefined {
  const target = normalizeSourceUrl(url)
  if (!target) return undefined
  return scoutCase.sources.find(source => normalizeSourceUrl(source.url) === target)
}

export function addClaim(scoutCase: ScoutCase, claim: ScoutClaim): ScoutCase {
  if (scoutCase.claims.some(item => item.claimId === claim.claimId)) {
    throw new Error(`Duplicate claim: ${claim.claimId}`)
  }
  validateClaimEvidence(scoutCase, claim)
  return { ...scoutCase, claims: [...scoutCase.claims, claim] }
}

function validateClaimEvidence(
  scoutCase: ScoutCase,
  claim: Pick<ScoutClaim, 'status' | 'evidenceLevel' | 'sourceIds'>,
): void {
  const knownSources = new Set(scoutCase.sources.map(source => source.sourceId))
  const missingSource = claim.sourceIds.find(sourceId => !knownSources.has(sourceId))
  if (missingSource) throw new Error(`Unknown source: ${missingSource}`)
  if (
    claim.sourceIds.length === 0
    && claim.status !== 'unknown'
    && claim.status !== 'needs_verification'
  ) {
    throw new Error('Claims without sources must remain unknown or needs_verification')
  }
  if (claim.status === 'verified' && claim.evidenceLevel === 'E0') {
    throw new Error('Verified claims require at least E1 evidence')
  }
  const evidenceRank: Record<EvidenceLevel, number> = { E0: 0, E1: 1, E2: 2, E3: 3 }
  const strongestSourceRank = scoutCase.sources
    .filter(source => claim.sourceIds.includes(source.sourceId))
    .reduce((rank, source) => Math.max(rank, evidenceRank[source.evidenceLevel]), 0)
  if (evidenceRank[claim.evidenceLevel] > strongestSourceRank) {
    throw new Error(`Claim evidence ${claim.evidenceLevel} exceeds its strongest source`)
  }
}

export function verifyClaim(
  scoutCase: ScoutCase,
  input: {
    claimId: string
    evidenceLevel: EvidenceLevel
    sourceIds: string[]
    nextAction: string
    confidenceNote: string
  },
): ScoutCase {
  const claimIndex = scoutCase.claims.findIndex(claim => claim.claimId === input.claimId)
  if (claimIndex < 0) throw new Error(`Unknown claim: ${input.claimId}`)
  const current = scoutCase.claims[claimIndex]
  const verified: ScoutClaim = {
    ...current,
    status: 'verified',
    evidenceLevel: input.evidenceLevel,
    sourceIds: [...input.sourceIds],
    nextAction: input.nextAction,
    confidenceNote: input.confidenceNote,
    history: [
      ...(current.history ?? []),
      {
        status: current.status,
        evidenceLevel: current.evidenceLevel,
        sourceIds: [...current.sourceIds],
        nextAction: current.nextAction,
        confidenceNote: current.confidenceNote,
      },
    ],
  }
  validateClaimEvidence(scoutCase, verified)
  const claims = [...scoutCase.claims]
  claims[claimIndex] = verified
  return { ...scoutCase, claims }
}

/** Source host, used to decide whether two sources are independent (not mirrors). */
function sourceHost(source: ScoutSource): string {
  if (!source.url) return ''
  try {
    return new URL(source.url).hostname.toLowerCase()
  } catch {
    return ''
  }
}

/** An E3 registry/regulator/official-filing source over HTTPS. */
function isAuthoritativeIdentitySource(
  source: ScoutSource,
  authoritySuffixes: readonly string[],
): boolean {
  return source.evidenceLevel === 'E3'
    && IDENTITY_SOURCE_TYPES.has(source.type)
    && isTrustedAuthorityUrl(source.url, authoritySuffixes)
}

export interface IdentityVerificationInput {
  legalEntity: string
  registrationNumber: string
  registeredRegion: string
  legalRepresentative: string
  brandRelationship: string
  sourceIds: string[]
  /**
   * Optional per-field provenance. When provided, every field must be covered
   * and the tier is derived from what actually supports the registration
   * number: an E3 authoritative source there means `verified`, otherwise
   * two-or-more independent sources covering all fields means `corroborated`.
   */
  fieldSources?: Partial<Record<IdentityField, string[]>>
}

/**
 * Verify the legal subject.
 *
 * Reaching `verified` requires an E3 registry/regulator/official-filing source
 * that backs the registration number — a page that merely mentions the company
 * does not count. Without that, two independent sources covering every identity
 * field yield `corroborated`: decision-useful and honestly labelled, never
 * presented as official verification.
 */
export function verifyIdentity(
  scoutCase: ScoutCase,
  input: IdentityVerificationInput,
  authoritySuffixes: readonly string[] = DEFAULT_AUTHORITY_HOST_SUFFIXES,
): ScoutCase {
  const requiredValues = [
    input.legalEntity,
    input.registrationNumber,
    input.registeredRegion,
    input.legalRepresentative,
    input.brandRelationship,
  ]
  if (requiredValues.some(value => value.trim().length === 0)) {
    throw new Error('Company identity fields must not be blank')
  }
  if (input.sourceIds.length === 0) {
    throw new Error('Company identity verification requires at least one source')
  }
  const sources = input.sourceIds.map(sourceId => {
    const source = scoutCase.sources.find(item => item.sourceId === sourceId)
    if (!source) throw new Error(`Unknown source: ${sourceId}`)
    return source
  })
  const sourceById = new Map(sources.map(source => [source.sourceId, source]))
  const authoritative = sources.filter(source => isAuthoritativeIdentitySource(source, authoritySuffixes))

  let identityStatus: IdentityStatus
  let identityEvidence: Partial<Record<IdentityField, string[]>> | undefined
  if (input.fieldSources && Object.keys(input.fieldSources).length > 0) {
    const evidence: Partial<Record<IdentityField, string[]>> = {}
    for (const field of IDENTITY_FIELDS) {
      const ids = (input.fieldSources[field] ?? []).map(value => value.trim()).filter(Boolean)
      for (const id of ids) {
        if (!sourceById.has(id)) {
          throw new Error(
            `Unknown source for identity field ${field}: ${id} (all field sources must also appear in sourceIds)`,
          )
        }
      }
      if (ids.length) evidence[field] = [...new Set(ids)]
    }
    const missing = IDENTITY_FIELDS.filter(field => !evidence[field]?.length)
    if (missing.length) {
      throw new Error(`Identity evidence is missing for: ${missing.join(', ')}`)
    }
    const registrationSources = evidence.registrationNumber!.map(id => sourceById.get(id)!)
    const registrationAuthoritative = registrationSources.some(source =>
      isAuthoritativeIdentitySource(source, authoritySuffixes),
    )
    const used = [...new Set(IDENTITY_FIELDS.flatMap(field => evidence[field]!))]
    const distinctHosts = new Set(used.map(id => sourceHost(sourceById.get(id)!)).filter(Boolean))
    if (registrationAuthoritative) {
      identityStatus = 'verified'
    } else if (used.length >= 2 && distinctHosts.size >= 2) {
      identityStatus = 'corroborated'
    } else {
      throw new Error(
        'Company identity verification requires an E3 registry/regulator/official-filing source for the '
        + 'registration number, or at least two independent sources covering every identity field',
      )
    }
    identityEvidence = evidence
  } else if (authoritative.length > 0) {
    identityStatus = 'verified'
  } else {
    const distinctHosts = new Set(sources.map(sourceHost).filter(Boolean))
    if (sources.length >= 2 && distinctHosts.size >= 2) {
      identityStatus = 'corroborated'
    } else {
      throw new Error(
        'Company identity verification requires a linked E3 registry, regulator, or official filing source '
        + '(or at least two independent sources for a corroborated identity)',
      )
    }
  }

  return {
    ...scoutCase,
    subject: {
      ...scoutCase.subject,
      possibleLegalEntity: input.legalEntity,
      registrationNumber: input.registrationNumber,
      registeredRegion: input.registeredRegion,
      legalRepresentative: input.legalRepresentative,
      brandRelationship: input.brandRelationship,
      identitySourceIds: [...input.sourceIds],
      identityStatus,
      ...(identityEvidence ? { identityEvidence } : {}),
    },
  }
}

const REQUIRED_DIMENSIONS: readonly ClaimDimension[] = ['role_existence', 'reporting_line', 'mandate']

interface DecisionAssessment {
  decision: Decision
  reasonCode: DecisionReasonCode
  blockingContradiction: boolean
  missingRequiredDimension?: ClaimDimension
}

/**
 * Recompute the whole decision basis from the subject and claims (pure).
 *
 * Identity is blocking at every tier below `verified`: a corroborated identity
 * is decision-useful but is never silently upgraded to official verification.
 * PROCEED additionally requires every non-informational claim to be verified
 * and the three required role dimensions to be verified.
 */
function assessDecision(scoutCase: ScoutCase): DecisionAssessment {
  const blockingContradiction = scoutCase.claims.some(claim =>
    claim.impact === 'blocking' && claim.status === 'contradicted',
  )
  const identityUnverified = scoutCase.subject.identityStatus !== 'verified'
  const unresolvedMaterialClaim = scoutCase.claims.some(claim =>
    claim.impact !== 'informational' && claim.status !== 'verified',
  )
  const missingRequiredDimension = REQUIRED_DIMENSIONS.find(dimension =>
    !scoutCase.claims.some(claim => claim.dimension === dimension && claim.status === 'verified'),
  )
  let reasonCode: DecisionReasonCode
  if (blockingContradiction) reasonCode = 'unresolved'
  else if (identityUnverified) reasonCode = 'identity'
  else if (unresolvedMaterialClaim) reasonCode = 'unresolved'
  else if (missingRequiredDimension) reasonCode = 'missing_dimension'
  else reasonCode = 'proceed'
  const decision: Decision = blockingContradiction
    ? 'STOP'
    : reasonCode === 'proceed'
      ? 'PROCEED'
      : 'VERIFY'
  return { decision, reasonCode, blockingContradiction, missingRequiredDimension }
}

/** Pure decision reason code recomputed from the subject and claims, without stored state. */
export function explainDecision(scoutCase: ScoutCase): DecisionReasonCode {
  return assessDecision(scoutCase).reasonCode
}

export function decideCase(scoutCase: ScoutCase, opts?: { language?: ScoutLanguage }): ScoutCase {
  const t = scoutStrings(reportLanguage(opts?.language, scoutCase.language))
  const { decision, reasonCode, blockingContradiction, missingRequiredDimension } = assessDecision(scoutCase)
  const decisionReason = reasonCode === 'proceed'
    ? t.decisionReasons.proceed
    : reasonCode === 'identity'
      ? (scoutCase.subject.identityStatus === 'corroborated'
        ? (scoutCase.claims.some(claim => claim.impact !== 'informational' && claim.status !== 'verified')
          ? t.decisionReasons.identityCorroborated
          : t.decisionReasons.identityCorroboratedClear)
        : t.decisionReasons.identity)
      : reasonCode === 'unresolved'
        ? (blockingContradiction ? t.decisionReasons.blockingContradiction : t.decisionReasons.unresolved)
        : formatScoutString(t.decisionReasons.missingDimension, { dimension: missingRequiredDimension ?? '' })
  return { ...scoutCase, decision, decisionReason, decisionReasonCode: reasonCode }
}

export interface DimensionCoverage {
  dimension: ClaimDimension
  verified: number
  open: number
  untouched: boolean
}

/** Investigation coverage per dimension, in `CLAIM_DIMENSIONS` order. */
export function computeCoverage(scoutCase: ScoutCase): DimensionCoverage[] {
  return CLAIM_DIMENSIONS.map(dimension => {
    const claims = scoutCase.claims.filter(claim => claim.dimension === dimension)
    const verified = claims.filter(claim => claim.status === 'verified').length
    return {
      dimension,
      verified,
      open: claims.length - verified,
      untouched: claims.length === 0,
    }
  })
}

const IMPACT_RANK: Record<ClaimImpact, number> = { blocking: 0, material: 1, informational: 2 }

function byImpact(claims: ScoutClaim[]): ScoutClaim[] {
  return [...claims].sort((a, b) => IMPACT_RANK[a.impact] - IMPACT_RANK[b.impact])
}

const INTERVIEW_QUESTION_LIMIT = 12

/** Trim-key dedupe that keeps the first occurrence and drops blank questions. */
function dedupeQuestions(questions: readonly string[]): string[] {
  const seen = new Set<string>()
  const unique: string[] = []
  for (const question of questions) {
    const key = question.trim()
    if (!key || seen.has(key)) continue
    seen.add(key)
    unique.push(question)
  }
  return unique
}

/**
 * Derive a deduplicated, prioritized interview question list from the case.
 *
 * Only two sources feed the list now:
 * - explicit `claim.interviewQuestion` values (what the model actually decided
 *   is worth asking), ordered by claim impact;
 * - one dimension-default question for missing required dimensions, dimensions
 *   with open claims, and untouched dimensions.
 *
 * `claim.nextAction` is deliberately excluded — it is a research instruction
 * ("verify this claim"), not something a candidate can ask in an interview.
 * The case's curated questions reserve their full quota and are always kept.
 */
export function generateInterviewQuestions(
  scoutCase: ScoutCase,
  opts?: { language?: ScoutLanguage },
): string[] {
  const t = scoutStrings(reportLanguage(opts?.language, scoutCase.language))
  const askable = byImpact(scoutCase.claims.filter(claim =>
    claim.impact !== 'informational' && claim.status !== 'verified' && claim.interviewQuestion?.trim(),
  ))
    .map(claim => claim.interviewQuestion!.trim())
  const missingDimensions = REQUIRED_DIMENSIONS.filter(dimension =>
    !scoutCase.claims.some(claim => claim.dimension === dimension && claim.status === 'verified'),
  )
  const coverage = computeCoverage(scoutCase)
  const untouchedDimensions = coverage.filter(item => item.untouched).map(item => item.dimension)
  const openDimensions = coverage
    .filter(item => !item.untouched && item.open > 0)
    .map(item => item.dimension)
    .filter(dimension => !missingDimensions.includes(dimension))
  const head = dedupeQuestions([
    ...askable,
    ...missingDimensions.map(dimension => t.questions[dimension]),
    ...openDimensions.map(dimension => t.questions[dimension]),
    ...untouchedDimensions.map(dimension => t.questions[dimension]),
  ])
  const curated = scoutCase.interviewQuestions
  const headBudget = Math.max(0, INTERVIEW_QUESTION_LIMIT - curated.length)
  return dedupeQuestions([...head.slice(0, headBudget), ...curated]).slice(0, INTERVIEW_QUESTION_LIMIT)
}

/** Trim a long string for list/table use. */
const clipText = (text: string, limit: number): string =>
  text.length > limit ? `${text.slice(0, limit - 1)}…` : text

/**
 * Short human source label derived from the source title.
 * The report body never shows internal source ids; ids stay in the appendices.
 */
function shortSourceLabel(source: ScoutSource): string {
  const cleaned = source.title.replace(/（[^）]*）|\([^)]*\)/g, ' ').trim()
  const colon = cleaned.split(/[：:]/)
  if (colon.length > 1 && colon[0].trim()) return clipText(colon[0].trim(), 16)
  const dash = cleaned.split(' - ')
  const candidate = dash.length > 1 ? dash[dash.length - 1].trim() : cleaned
  return clipText(candidate || source.title, 16)
}

/** Version stamped into `report.md` and `report.json`. */
export const REPORT_SCHEMA_VERSION = 'dsh-scout.report.v1' as const

/** Newest source capture date (or newest event date), used as the evidence basis. */
export function evidenceDateOf(scoutCase: ScoutCase): string | null {
  const dates = [
    ...scoutCase.sources.map(source => source.capturedAt),
    ...(scoutCase.events ?? []).map(event => event.at),
  ]
    .filter((value): value is string => typeof value === 'string' && value.length >= 10)
    .map(value => value.slice(0, 10))
    .sort()
  return dates.at(-1) ?? null
}

const citationCount = (scoutCase: ScoutCase, sourceId: string): number => {
  const identityUses = scoutCase.subject.identitySourceIds.includes(sourceId) ? 1 : 0
  return identityUses + scoutCase.claims.filter(claim => claim.sourceIds.includes(sourceId)).length
}

const gapText = (gap: CompletenessGap, t: ReturnType<typeof scoutStrings>): string =>
  formatScoutString(t.report.completeness.gaps[gap.code], {
    count: gap.count ?? 0,
    dimension: gap.dimension ? t.dimensions[gap.dimension] : '',
    days: gap.days ?? 0,
  })

const auditMessageText = (issue: AuditIssue, t: ReturnType<typeof scoutStrings>): string =>
  formatScoutString(t.report.audit.codes[issue.code].message, {
    claimId: issue.refs[0] ?? '',
    dimension: issue.dimension ? t.dimensions[issue.dimension] : '',
    count: issue.count ?? 0,
  })

const auditFixText = (issue: AuditIssue, t: ReturnType<typeof scoutStrings>): string =>
  formatScoutString(t.report.audit.codes[issue.code].fix, {
    claimId: issue.refs[0] ?? '',
    dimension: issue.dimension ? t.dimensions[issue.dimension] : '',
    count: issue.count ?? 0,
  })

/** One-line human summary of a case event, localized. */
function eventSummary(event: ScoutEvent, t: ReturnType<typeof scoutStrings>): string {
  const detail = event.detail ?? {}
  const text = (key: string) => (typeof detail[key] === 'string' ? detail[key] as string : '')
  switch (event.type) {
    case 'case_started':
      return [text('companyName'), text('roleTitle')].filter(Boolean).join(' · ')
    case 'source_added':
    case 'source_updated':
      return [text('sourceId'), text('title') ?? text('to')].filter(Boolean).join(' · ')
    case 'claim_added':
      return [text('claimId'), text('status'), text('dimension')].filter(Boolean).join(' · ')
    case 'identity_verified':
      return [text('legalEntity'), text('identityStatus')].filter(Boolean).join(' · ')
    case 'claim_verified':
      return [text('claimId'), text('evidenceLevel')].filter(Boolean).join(' · ')
    case 'case_exported':
      return text('targetDir')
    case 'case_imported':
    case 'case_rehydrated':
      return text('sourceDir')
    default:
      return ''
  }
}

/**
 * Stage-based evidence report (0.9.4 readability rework).
 *
 * The body speaks the reader's language: no E-codes, no source ids, no internal
 * status enums, and no item rendered five times. Sections follow the decision
 * stages (verdict -> subject -> confirmed -> open -> risks -> questions -> gap),
 * with a technical audit trail in the appendices.
 */
export function renderReport(scoutCase: ScoutCase, opts?: { language?: ScoutLanguage }): string {
  const t = scoutStrings(reportLanguage(opts?.language, scoutCase.language))
  const r = t.report
  const completeness = computeCompleteness(scoutCase)
  const audit = auditCase(scoutCase)
  const zh = t.language === 'zh-CN'
  const metaSep = zh ? ' ｜ ' : ' | '
  const labelValue = (label: string, value: string) => `${label}${zh ? '：' : ': '}${value}`
  const table = (headers: string[], rows: string[][]): string[] => [
    `| ${headers.join(' | ')} |`,
    `|${headers.map(() => '---').join('|')}|`,
    ...rows.map(cells => `| ${cells.map(cell => cell.replace(/\|/g, '/')).join(' | ')} |`),
  ]
  const sourceById = new Map(scoutCase.sources.map(source => [source.sourceId, source]))
  const sourcesLabel = (ids: string[]): string => {
    if (!ids.length) return t.claim.noSourceIds
    const labels = ids.map(id => {
      const source = sourceById.get(id)
      return source ? shortSourceLabel(source) : id
    })
    return labels.join(t.coverage.separator)
  }
  const latestCaptured = (ids: string[]): string => {
    const dates = ids
      .map(id => sourceById.get(id)?.capturedAt)
      .filter((value): value is string => typeof value === 'string' && value.length >= 10)
      .map(value => value.slice(0, 10))
      .sort()
    return dates.length ? dates[dates.length - 1] : ''
  }
  const capturedText = (ids: string[]): string => {
    const date = latestCaptured(ids)
    return date ? formatScoutString(r.captured, { date }) : ''
  }
  const statusText = (claim: ScoutClaim) => t.statuses[claim.status]
  const levelText = (level: EvidenceLevel) => r.levelLabels[level]
  const impactText = (impact: ClaimImpact) => t.impacts[impact]
  const dimensionText = (dimension: ClaimDimension) => t.dimensions[dimension]

  const claims = scoutCase.claims
  const coverage = computeCoverage(scoutCase)
  const verified = claims.filter(claim => claim.status === 'verified')
  const openClaims = claims.filter(claim => claim.status !== 'verified')
  const materialOpen = openClaims.filter(claim => claim.impact !== 'informational')
  const requiredDimensions: readonly ClaimDimension[] = ['role_existence', 'reporting_line', 'mandate']
  const requiredOpen = openClaims.filter(claim => requiredDimensions.includes(claim.dimension))
  const fundingOpen = openClaims.find(claim => claim.dimension === 'financing_and_commercialization')
  const riskOpen = openClaims.find(claim => claim.dimension === 'risk')
  const subject = scoutCase.subject
  const entityName = subject.name

  const openCount = materialOpen.length
  const decisionSentence = scoutCase.decision === 'STOP'
    ? r.decisionSentences.stop
    : scoutCase.decision === 'PROCEED'
      ? r.decisionSentences.proceed
      : scoutCase.decisionReasonCode === 'identity'
        ? (subject.identityStatus === 'corroborated'
          ? formatScoutString(r.decisionSentences.corroborated, { open: openCount })
          : r.decisionSentences.identity)
        : (openCount
          ? formatScoutString(r.decisionSentences.unresolved, { open: openCount })
          : (subject.identityStatus !== 'verified' ? r.decisionSentences.identity : r.decisionSentences.proceed))

  // 30-second verdict facts.
  const businessClaim = verified.find(claim => claim.dimension === 'product_and_technology')
    ?? claims.find(claim => claim.dimension === 'product_and_technology')
  const fundingClaims = claims.filter(claim => claim.dimension === 'financing_and_commercialization')
  const entityFact = subject.possibleLegalEntity
    ? formatScoutString(r.quick.entity, {
      entity: subject.possibleLegalEntity,
      registrationNumber: subject.registrationNumber ?? '—',
      region: subject.registeredRegion ?? '—',
      representative: subject.legalRepresentative ?? '—',
    })
    : formatScoutString(r.quick.entityUnverified, { entity: entityName })
  const businessFact = businessClaim
    ? formatScoutString(r.quick.business, { text: clipText(businessClaim.text.replace(/。$/, ''), 80) })
    : r.quick.businessUnknown
  const capitalFact = fundingClaims.length
    ? formatScoutString(r.quick.capital, {
      text: clipText(fundingClaims[0].text.replace(/。$/, ''), 80),
      suffix: fundingClaims.length > 1
        ? formatScoutString(r.quick.capitalSuffix, { count: fundingClaims.length - 1 })
        : '',
    })
    : r.quick.capitalUnknown

  // Top confirmations: identity -> role -> funding -> reputation.
  const confirmations: string[] = []
  if (subject.identityStatus !== 'verified') confirmations.push(r.quick.confirmIdentity)
  if (requiredOpen.length) confirmations.push(r.quick.confirmRole)
  if (fundingOpen?.interviewQuestion) confirmations.push(clipText(fundingOpen.interviewQuestion, 44))
  if (riskOpen) confirmations.push(r.quick.confirmRisk)
  const topConfirmations = confirmations.slice(0, 3)

  const lines: string[] = []
  lines.push(`# ${entityName}`)
  lines.push('')
  const metaParts = [
    labelValue(r.meta.role, scoutCase.role.title),
    labelValue(r.meta.location, scoutCase.role.location ?? r.meta.unknownLocation),
    labelValue(r.meta.decision, `${t.decisions[scoutCase.decision]}${zh ? '（' : ' ('}${scoutCase.decision}${zh ? '）' : ')'}`),
  ]
  const evidenceDate = scoutCase.sources.map(source => source.capturedAt).filter(Boolean).map(value => String(value).slice(0, 10)).sort().at(-1) ?? ''
  if (evidenceDate) metaParts.splice(2, 0, labelValue(r.meta.evidenceAsOf, evidenceDate))
  lines.push(`> ${metaParts.join(metaSep)}`)
  lines.push(`> ${labelValue(r.meta.objective, scoutCase.decisionObjective)}`)
  const dossierParts = [
    labelValue(r.meta.caseId, scoutCase.caseId),
    labelValue(r.meta.reportVersion, REPORT_SCHEMA_VERSION),
    labelValue(r.meta.completeness, `${completeness.score}/100 (${completeness.grade})`),
    ...(completeness.asOf ? [labelValue(r.meta.evidenceBasis, completeness.asOf)] : []),
  ]
  lines.push(`> ${dossierParts.join(metaSep)}`)
  lines.push(r.readingGuide)
  lines.push(r.confidenceLegend)
  lines.push('')

  // S0 verdict.
  lines.push(r.quick.heading)
  lines.push('')
  lines.push(`**${t.decisions[scoutCase.decision]}**：${decisionSentence}`.replace('：', zh ? '：' : ': '))
  lines.push('')
  lines.push(`- ${entityFact}`)
  lines.push(`- ${businessFact}`)
  lines.push(`- ${capitalFact}`)
  lines.push('')
  if (topConfirmations.length) {
    lines.push(r.quick.confirmHeading)
    lines.push('')
    topConfirmations.forEach((item, index) => lines.push(`${index + 1}. ${item}`))
    lines.push('')
  }

  // Completeness dashboard: the reader learns how much of the investigation
  // exists before reading the evidence, and exactly what is missing.
  lines.push(r.sections.completeness)
  lines.push('')
  lines.push(formatScoutString(r.completeness.scoreLine, {
    score: completeness.score,
    grade: completeness.grade,
    label: r.completeness.gradeLabels[completeness.grade],
  }))
  lines.push(formatScoutString(r.completeness.evidenceLine, {
    sources: completeness.metrics.sources,
    e3: completeness.metrics.sourcesByLevel.E3,
    e2: completeness.metrics.sourcesByLevel.E2,
    e1: completeness.metrics.sourcesByLevel.E1,
    e0: completeness.metrics.sourcesByLevel.E0,
    hosts: completeness.metrics.distinctSourceHosts,
    verified: completeness.metrics.claimsVerified,
    open: completeness.metrics.claimsOpen,
    untouched: completeness.metrics.untouchedDimensions,
  }))
  if (completeness.gaps.length) {
    lines.push(r.completeness.missingHeading)
    completeness.gaps.slice(0, 5).forEach(gap => lines.push(`  - ${gapText(gap, t)}`))
    if (completeness.gaps.length > 5) lines.push(`  - +${completeness.gaps.length - 5} more`)
  } else {
    lines.push(r.completeness.missingNone)
  }
  if (completeness.nextGrade) {
    lines.push(formatScoutString(r.completeness.nextGrade, {
      grade: completeness.nextGrade,
      points: completeness.pointsToNextGrade,
      hint: completeness.gaps.length ? gapText(completeness.gaps[0], t) : r.completeness.missingNone,
    }))
  } else {
    lines.push(r.completeness.maxGrade)
  }
  lines.push('')

  // S1 identity.
  lines.push(r.sections.identity)
  lines.push('')
  const tierText = subject.identityStatus === 'verified'
    ? r.tier.verified
    : subject.identityStatus === 'corroborated'
      ? r.tier.corroborated
      : r.tier.unverified
  const identityRows = [
    [t.identity.fieldLabels.legalEntity, subject.possibleLegalEntity ?? t.identity.unknown],
    [t.identity.fieldLabels.registrationNumber, subject.registrationNumber ?? t.identity.unknown],
    [t.identity.fieldLabels.registeredRegion, subject.registeredRegion ?? t.identity.unknown],
    [t.identity.fieldLabels.legalRepresentative, subject.legalRepresentative ?? t.identity.unknown],
    [t.identity.fieldLabels.brandRelationship, subject.brandRelationship ?? t.identity.unknown],
    [r.labels.tier, tierText],
  ]
  lines.push(...table([r.tableHeaders.item, r.tableHeaders.value], identityRows))
  lines.push('')
  lines.push(`**${r.labels.means}**：${subject.identityStatus === 'verified' ? r.tier.meansVerified : r.tier.meansOther}`
    .replace('：', zh ? '：' : ': '))
  lines.push('')

  // S2 confirmed facts by theme.
  const themeDefs: Array<{ title: string; dimensions: ClaimDimension[] }> = [
    { title: r.themes.business, dimensions: ['product_and_technology', 'market_and_competition'] },
    { title: r.themes.capital, dimensions: ['financing_and_commercialization'] },
    { title: r.themes.organization, dimensions: ['organization_and_hr', 'company_and_founder'] },
  ]
  lines.push(r.sections.confirmed)
  lines.push('')
  let confirmedPrinted = 0
  for (const theme of themeDefs) {
    const group = verified.filter(claim => theme.dimensions.includes(claim.dimension))
    if (!group.length) continue
    confirmedPrinted += group.length
    lines.push(`### ${theme.title}`)
    lines.push('')
    for (const claim of group) {
      lines.push(formatScoutString(r.confirmedItem, {
        text: claim.text,
        status: statusText(claim),
        level: levelText(claim.evidenceLevel),
        sources: sourcesLabel(claim.sourceIds),
        captured: capturedText(claim.sourceIds),
      }))
    }
    lines.push('')
  }
  if (!confirmedPrinted) {
    lines.push(r.empty.noVerified)
    lines.push('')
  }

  // S3 leads and open items.
  lines.push(r.sections.open)
  lines.push('')
  const interviewItems = openClaims.filter(claim => claim.interviewQuestion?.trim() && claim.dimension !== 'risk')
  const externalItems = openClaims.filter(claim =>
    !claim.interviewQuestion?.trim() && claim.dimension !== 'risk' && claim.dimension !== 'identity',
  )
  const conflictItems = claims.filter(claim => claim.status === 'contradicted')
  let openPrinted = 0
  if (interviewItems.length) {
    openPrinted += interviewItems.length
    lines.push(r.openSubheads.interview)
    lines.push('')
    for (const claim of interviewItems) {
      lines.push(`- ${clipText(claim.text, 120)}`)
      lines.push(`  - ${formatScoutString(r.openInterviewLine, {
        status: statusText(claim),
        level: levelText(claim.evidenceLevel),
        ask: r.labels.ask,
        question: claim.interviewQuestion!.trim(),
      })}`)
    }
    lines.push('')
  }
  if (externalItems.length) {
    openPrinted += externalItems.length
    lines.push(r.openSubheads.external)
    lines.push('')
    for (const claim of externalItems) {
      lines.push(`- ${clipText(claim.text, 120)}`)
      lines.push(`  - ${formatScoutString(r.openExternalLine, {
        status: statusText(claim),
        level: levelText(claim.evidenceLevel),
        next: r.labels.nextStep,
        action: claim.nextAction,
      })}`)
    }
    lines.push('')
  }
  if (conflictItems.length) {
    openPrinted += conflictItems.length
    lines.push(r.openSubheads.conflict)
    lines.push('')
    for (const claim of conflictItems) lines.push(`- ${clipText(claim.text, 140)}`)
    lines.push('')
  }
  if (!openPrinted) {
    lines.push(r.empty.noOpen)
    lines.push('')
  }

  // S4 risks grouped by severity.
  lines.push(r.sections.risk)
  lines.push('')
  const riskClaims = claims.filter(claim => claim.dimension === 'risk')
  let riskPrinted = 0
  for (const impact of ['blocking', 'material', 'informational'] as const) {
    const group = riskClaims.filter(claim => claim.impact === impact)
    if (!group.length) continue
    riskPrinted += group.length
    lines.push(`**${impactText(impact)}**`)
    lines.push('')
    for (const claim of group) {
      lines.push(formatScoutString(r.riskLine, {
        text: claim.text,
        status: statusText(claim),
        level: levelText(claim.evidenceLevel),
        advice: r.labels.advice,
        action: claim.nextAction,
      }))
    }
    lines.push('')
  }
  if (!riskPrinted) {
    lines.push(r.empty.noRisks)
    lines.push('')
  }

  // S5 interview questions grouped by theme.
  lines.push(r.sections.interview)
  lines.push('')
  const questions = generateInterviewQuestions(scoutCase, { language: t.language })
  const questionGroups = [
    { title: r.questionThemes.role, keywords: r.questionKeywords.role },
    { title: r.questionThemes.capital, keywords: r.questionKeywords.capital },
    { title: r.questionThemes.product, keywords: r.questionKeywords.product },
    { title: r.questionThemes.process, keywords: r.questionKeywords.process },
  ].map(group => ({ ...group, regex: new RegExp(group.keywords.join('|'), 'i'), matched: [] as string[] }))
  const generalQuestions: string[] = []
  for (const question of questions) {
    const group = questionGroups.find(item => item.regex.test(question))
    if (group) group.matched.push(question)
    else generalQuestions.push(question)
  }
  let questionPrinted = 0
  for (const group of questionGroups) {
    if (!group.matched.length) continue
    questionPrinted += group.matched.length
    lines.push(`### ${group.title}`)
    lines.push('')
    for (const question of group.matched) lines.push(`- ${question}`)
    lines.push('')
  }
  if (generalQuestions.length) {
    questionPrinted += generalQuestions.length
    lines.push(`### ${r.questionThemes.general}`)
    lines.push('')
    for (const question of generalQuestions) lines.push(`- ${question}`)
    lines.push('')
  }
  if (!questionPrinted) {
    lines.push(r.empty.noQuestions)
    lines.push('')
  }

  // S6 what stands between here and the next step.
  lines.push(r.sections.gap)
  lines.push('')
  lines.push(formatScoutString(r.gapLine.why, { decision: t.decisions[scoutCase.decision], sentence: decisionSentence }))
  const toProceed: string[] = []
  if (subject.identityStatus !== 'verified') toProceed.push(r.gapLine.identityItem)
  for (const claim of requiredOpen) {
    toProceed.push(`${dimensionText(claim.dimension)}${zh ? '：' : ': '}${clipText(claim.interviewQuestion ?? claim.text, 56)}`)
  }
  for (const claim of materialOpen.filter(item => !requiredOpen.includes(item) && item.dimension !== 'risk')) {
    toProceed.push(`${dimensionText(claim.dimension)}${zh ? '：' : ': '}${clipText(claim.nextAction, 56)}`)
  }
  if (toProceed.length) {
    lines.push(r.gapLine.toProceed)
    for (const item of toProceed) lines.push(`  - ${item}`)
  }
  if (topConfirmations.length) {
    lines.push(r.gapLine.minActions)
    topConfirmations.forEach((item, index) => lines.push(`  ${index + 1}. ${item}`))
  }
  lines.push('')

  // S7 decision basis: support, blockers, and the evidence that would flip it.
  lines.push(r.sections.decisionBasis)
  lines.push('')
  lines.push(r.decisionBasis.supportHeading)
  const supportItems: string[] = []
  if (subject.identityStatus === 'verified') {
    supportItems.push(formatScoutString(r.decisionBasis.supportIdentity, {
      entity: subject.possibleLegalEntity ?? entityName,
      registration: subject.registrationNumber ?? '—',
      region: subject.registeredRegion ?? '—',
    }))
  } else if (subject.identityStatus === 'corroborated') {
    supportItems.push(formatScoutString(r.decisionBasis.supportCorroborated, {
      entity: subject.possibleLegalEntity ?? entityName,
      hosts: new Set(scoutCase.sources.map(source => { try { return new URL(source.url ?? '').hostname } catch { return '' } }).filter(Boolean)).size,
    }))
  }
  verified.slice(0, 4).forEach(claim => supportItems.push(formatScoutString(r.decisionBasis.supportVerified, {
    dimension: dimensionText(claim.dimension),
    text: clipText(claim.text, 90),
  })))
  if (supportItems.length) lines.push(...supportItems)
  else lines.push(r.decisionBasis.none)
  lines.push('')
  lines.push(r.decisionBasis.blockerHeading)
  const blockerItems: string[] = []
  if (subject.identityStatus !== 'verified') {
    blockerItems.push(formatScoutString(r.decisionBasis.blockerIdentity, { tier: tierText }))
  }
  if (materialOpen.length) {
    blockerItems.push(formatScoutString(r.decisionBasis.blockerOpen, {
      count: materialOpen.length,
      blocking: materialOpen.filter(claim => claim.impact === 'blocking').length,
    }))
  }
  if (conflictItems.length) {
    blockerItems.push(formatScoutString(r.decisionBasis.blockerContradiction, { count: conflictItems.length }))
  }
  for (const dimension of requiredDimensions) {
    if (!claims.some(claim => claim.dimension === dimension && claim.status === 'verified')) {
      blockerItems.push(formatScoutString(r.decisionBasis.blockerDimension, { dimension: dimensionText(dimension) }))
    }
  }
  if (blockerItems.length) lines.push(...blockerItems)
  else lines.push(r.decisionBasis.none)
  lines.push('')
  lines.push(r.decisionBasis.flipHeading)
  const flipItems: string[] = []
  if (subject.identityStatus !== 'verified') {
    flipItems.push(formatScoutString(r.decisionBasis.flipIdentity, { registration: subject.registrationNumber ?? '—' }))
  }
  for (const dimension of requiredDimensions) {
    if (!claims.some(claim => claim.dimension === dimension && claim.status === 'verified')) {
      flipItems.push(formatScoutString(r.decisionBasis.flipDimension, { dimension: dimensionText(dimension) }))
    }
  }
  if (conflictItems.length) flipItems.push(r.decisionBasis.flipContradiction)
  if (scoutCase.decision === 'PROCEED') flipItems.push(r.decisionBasis.flipKeep)
  else if (!blockerItems.length) flipItems.push(r.decisionBasis.flipProceed)
  if (flipItems.length) lines.push(...flipItems)
  else lines.push(r.decisionBasis.none)
  lines.push('')

  // S8 evidence quality: what the report rests on, not just how many sources.
  lines.push(r.sections.evidenceQuality)
  lines.push('')
  lines.push(formatScoutString(r.evidenceQuality.summary, {
    sources: completeness.metrics.sources,
    e3: completeness.metrics.sourcesByLevel.E3,
    e2: completeness.metrics.sourcesByLevel.E2,
    e1: completeness.metrics.sourcesByLevel.E1,
    e0: completeness.metrics.sourcesByLevel.E0,
    hosts: completeness.metrics.distinctSourceHosts,
    oldest: completeness.metrics.oldestSourceAt ?? '—',
    latest: completeness.metrics.latestSourceAt ?? '—',
    stale: completeness.metrics.staleSources,
  }))
  lines.push(formatScoutString(r.evidenceQuality.citationLine, {
    cited: completeness.metrics.citedSources,
    orphan: completeness.metrics.orphanSources,
  }))
  lines.push(formatScoutString(r.evidenceQuality.claimLine, {
    single: completeness.metrics.singleSourceClaims,
    unsourced: completeness.metrics.unsourcedClaims,
    noAction: completeness.metrics.claimsWithoutAction,
  }))
  lines.push(formatScoutString(r.evidenceQuality.dimensionLine, {
    verifiedDims: completeness.metrics.verifiedDimensions,
    untouched: completeness.metrics.untouchedDimensions,
  }))
  const singleSourceClaims = claims.filter(claim => claim.sourceIds.length === 1)
  if (singleSourceClaims.length) {
    lines.push('')
    lines.push(r.evidenceQuality.singleSourceHeading)
    singleSourceClaims.slice(0, 5).forEach(claim => lines.push(formatScoutString(r.evidenceQuality.singleSourceItem, {
      claimId: claim.claimId,
      text: clipText(claim.text, 80),
      source: sourcesLabel(claim.sourceIds),
    })))
    if (singleSourceClaims.length > 5) lines.push(`- +${singleSourceClaims.length - 5} more`)
  }
  if (!singleSourceClaims.length && !completeness.metrics.orphanSources && !completeness.metrics.staleSources) {
    lines.push(r.evidenceQuality.none)
  }
  lines.push('')

  // S9 unknowns: untouched dimensions and claims explicitly left unresolved.
  lines.push(r.sections.unknowns)
  lines.push('')
  const untouched = coverage.filter(item => item.untouched).map(item => dimensionText(item.dimension))
  if (untouched.length) {
    lines.push(formatScoutString(r.unknowns.untouchedLine, {
      count: untouched.length,
      dimensions: untouched.join(t.coverage.separator),
    }))
  }
  const explicitUnknown = claims.filter(claim => claim.status === 'unknown' || claim.status === 'needs_verification')
  if (explicitUnknown.length) {
    lines.push(r.unknowns.claimHeading)
    explicitUnknown.slice(0, 6).forEach(claim => lines.push(formatScoutString(r.unknowns.claimItem, {
      dimension: dimensionText(claim.dimension),
      text: clipText(claim.text, 90),
      action: clipText(claim.nextAction, 70),
    })))
    if (explicitUnknown.length > 6) lines.push(`  - +${explicitUnknown.length - 6} more`)
  }
  if (!untouched.length && !explicitUnknown.length) lines.push(r.unknowns.none)
  lines.push('')

  // S10 next actions: one ranked list, each item carrying the reason it matters.
  lines.push(r.sections.nextActions)
  lines.push('')
  const seriousIssues = audit.issues.filter(issue => issue.severity !== 'info')
  const actionIssues = (seriousIssues.length ? seriousIssues : audit.issues).slice(0, 8)
  if (actionIssues.length) {
    actionIssues.forEach((issue, index) => {
      lines.push(formatScoutString(r.nextActions.item, {
        index: index + 1,
        severity: r.audit.severity[issue.severity],
        action: auditFixText(issue, t),
      }) + formatScoutString(r.nextActions.why, { why: auditMessageText(issue, t) }))
    })
  } else {
    lines.push(r.nextActions.none)
  }
  lines.push('')

  // Audit appendix: every issue and its fix, so the score is explainable.
  lines.push(r.audit.heading)
  lines.push('')
  lines.push(formatScoutString(r.audit.scoreLine, {
    score: audit.score,
    grade: audit.grade,
    blocking: audit.counts.blocking,
    material: audit.counts.material,
    info: audit.counts.info,
  }))
  if (audit.issues.length) {
    audit.issues.slice(0, 12).forEach(issue => {
      lines.push(formatScoutString(r.audit.issueLine, {
        severity: r.audit.severity[issue.severity],
        message: auditMessageText(issue, t),
      }))
      lines.push(formatScoutString(r.audit.fixLine, { fix: auditFixText(issue, t) }))
    })
    if (audit.issues.length > 12) lines.push(`- +${audit.issues.length - 12} more`)
  } else {
    lines.push(r.audit.clean)
  }
  lines.push('')

  // Appendices: the technical audit trail.
  lines.push(r.sections.appendixSources)
  lines.push('')
  if (scoutCase.sources.length) {
    lines.push(...table(
      [r.tableHeaders.id, r.tableHeaders.source, r.tableHeaders.type, r.tableHeaders.level, r.tableHeaders.host, r.tableHeaders.capturedAt, r.tableHeaders.citations],
      scoutCase.sources.map(source => [
        source.sourceId,
        clipText(source.title, 42),
        r.sourceTypes[source.type],
        r.levelLabels[source.evidenceLevel],
        sourceHost(source) || '—',
        source.capturedAt?.slice(0, 10) ?? '—',
        String(citationCount(scoutCase, source.sourceId)),
      ]),
    ))
    for (const source of scoutCase.sources) {
      if (source.url) lines.push(`- ${source.sourceId}: ${source.url}`)
    }
    if (scoutCase.subject.identityEvidence) {
      const provenance = IDENTITY_FIELDS
        .map(field => {
          const ids = scoutCase.subject.identityEvidence?.[field]
          return ids?.length ? `${t.identity.fieldLabels[field]}=${ids.join(', ')}` : ''
        })
        .filter(Boolean)
        .join(zh ? '；' : '; ')
      if (provenance) lines.push(`- ${labelValue(r.labels.identityEvidence, provenance)}`)
    }
  } else {
    lines.push(t.empty.noSources)
  }
  lines.push('')

  lines.push(r.sections.appendixLedger)
  lines.push('')
  if (claims.length) {
    lines.push(...table(
      [r.tableHeaders.summary, r.tableHeaders.stage, r.tableHeaders.impact, r.tableHeaders.source, r.tableHeaders.confidence, r.tableHeaders.history, r.tableHeaders.next],
      claims.map(claim => [
        clipText(claim.text, 42),
        `${statusText(claim)} · ${levelText(claim.evidenceLevel)}`,
        impactText(claim.impact),
        claim.sourceIds.join(', ') || '—',
        clipText(claim.confidenceNote, 28),
        claim.history?.length ? String(claim.history.length) : '—',
        clipText(claim.nextAction, 26),
      ]),
    ))
  } else {
    lines.push(t.empty.noClaims)
  }
  lines.push('')

  lines.push(r.sections.appendixCoverage)
  lines.push('')
  for (const dimension of CLAIM_DIMENSIONS) {
    const group = claims.filter(claim => claim.dimension === dimension)
    const verifiedCount = group.filter(claim => claim.status === 'verified').length
    const openCountForDimension = group.length - verifiedCount
    const state = !group.length
      ? r.coverage.untouched
      : verifiedCount
        ? (openCountForDimension
          ? formatScoutString(r.coverage.withOpen, { verified: verifiedCount, open: openCountForDimension })
          : formatScoutString(r.coverage.verified, { verified: verifiedCount }))
        : formatScoutString(r.coverage.openOnly, { open: openCountForDimension })
    lines.push(`- ${dimensionText(dimension)}${zh ? '：' : ': '}${state}`)
  }
  lines.push('')

  lines.push(r.sections.appendixGlossary)
  lines.push('')
  const glossaryRows: string[][] = (['E3', 'E2', 'E1', 'E0'] as const).map(level => [
    level,
    r.levelLabels[level],
    r.levelMeanings[level],
  ])
  for (const status of ['verified', 'reported', 'inferred', 'contradicted', 'unknown', 'needs_verification'] as const) {
    glossaryRows.push([status, t.statuses[status], r.statusMeanings[status] ?? ''])
  }
  lines.push(...table([r.tableHeaders.code, r.tableHeaders.label, r.tableHeaders.meaning], glossaryRows))
  lines.push('')

  lines.push(r.sections.appendixTimeline)
  lines.push('')
  // Export/import/rehydration events are bookkeeping, not evidence. Keeping
  // them out of the human timeline makes `report.md` stable across an export
  // (the export itself appends one), while `report.json` still carries them.
  const timelineTypes = new Set(['case_started', 'source_added', 'source_updated', 'claim_added', 'identity_verified', 'claim_verified'])
  const events = (scoutCase.events ?? []).filter(event => timelineTypes.has(event.type))
  if (events.length) {
    if (events.length > 40) lines.push(`- +${events.length - 40} earlier event(s) omitted`)
    for (const event of events.slice(-40)) {
      const at = event.at.length >= 16 ? event.at.slice(0, 16).replace('T', ' ') : event.at
      const summary = eventSummary(event, t)
      lines.push(`- ${at} · ${r.eventTypes[event.type]}${summary ? ` · ${clipText(summary, 100)}` : ''}`)
    }
  } else {
    lines.push('- —')
  }
  lines.push('')
  lines.push(t.reportDisclaimer)
  lines.push('')
  return lines.join('\n')
}

export interface ReportAction {
  priority: 'blocking' | 'material' | 'info'
  code: string
  action: string
  why: string
  dimension?: ClaimDimension
  refs: string[]
}

/** Machine-readable companion of `report.md`; exported as `report.json`. */
export interface ScoutReportJson {
  schemaVersion: typeof REPORT_SCHEMA_VERSION
  case: {
    caseId: string
    title: string
    language: string
    decision: Decision
    decisionReason: string
    decisionReasonCode?: DecisionReasonCode
    objective: string
    role: ScoutCase['role']
    evidenceAsOf: string | null
  }
  identity: ScoutCase['subject']
  evidence: {
    metrics: CompletenessReport['metrics']
    sources: ScoutSource[]
  }
  claims: ScoutClaim[]
  coverage: DimensionCoverage[]
  interviewQuestions: string[]
  completeness: CompletenessReport
  audit: EvidenceAudit & { issues: Array<AuditIssue & { message: string; fix: string }> }
  nextActions: ReportAction[]
  timeline: Array<ScoutEvent & { summary: string }>
}

/**
 * Build the complete, language-aware report object. This is the same content
 * `renderReport` renders, expressed for machines; both are produced from the
 * same case so a reader and an integration never disagree about the verdict.
 */
export function buildReportJson(scoutCase: ScoutCase, opts?: { language?: ScoutLanguage; asOf?: string }): ScoutReportJson {
  const t = scoutStrings(reportLanguage(opts?.language, scoutCase.language))
  const completeness = computeCompleteness(scoutCase, opts?.asOf ? { asOf: opts.asOf } : {})
  const audit = auditCase(scoutCase, opts?.asOf ? { asOf: opts.asOf } : {})
  const localizedIssues = audit.issues.map(issue => ({
    ...issue,
    message: auditMessageText(issue, t),
    fix: auditFixText(issue, t),
  }))
  const seriousIssues = localizedIssues.filter(issue => issue.severity !== 'info')
  const nextActions: ReportAction[] = (seriousIssues.length ? seriousIssues : localizedIssues).map(issue => ({
    priority: issue.severity,
    code: issue.code,
    action: issue.fix,
    why: issue.message,
    ...(issue.dimension ? { dimension: issue.dimension } : {}),
    refs: issue.refs,
  }))
  return {
    schemaVersion: REPORT_SCHEMA_VERSION,
    case: {
      caseId: scoutCase.caseId,
      title: scoutCase.title,
      language: scoutCase.language,
      decision: scoutCase.decision,
      decisionReason: scoutCase.decisionReason,
      ...(scoutCase.decisionReasonCode ? { decisionReasonCode: scoutCase.decisionReasonCode } : {}),
      objective: scoutCase.decisionObjective,
      role: scoutCase.role,
      evidenceAsOf: completeness.asOf ?? evidenceDateOf(scoutCase),
    },
    identity: scoutCase.subject,
    evidence: { metrics: completeness.metrics, sources: scoutCase.sources },
    claims: scoutCase.claims,
    coverage: computeCoverage(scoutCase),
    interviewQuestions: generateInterviewQuestions(scoutCase, { language: t.language }),
    completeness,
    audit: {
      ...audit,
      issues: localizedIssues,
      fixes: [...new Set(localizedIssues.map(issue => issue.fix))],
    },
    nextActions,
    timeline: (scoutCase.events ?? []).map(event => ({ ...event, summary: eventSummary(event, t) })),
  }
}

export function appendEvent(scoutCase: ScoutCase, event: ScoutEvent): ScoutCase {
  const events = scoutCase.events ?? []
  if (events.some(item => item.eventId === event.eventId)) {
    throw new Error(`Duplicate event: ${event.eventId}`)
  }
  return { ...scoutCase, events: [...events, event] }
}

export const EXPORT_FILE_NAMES = [
  'case.json',
  'sources.json',
  'claims.json',
  'events.jsonl',
  'report.md',
  'report.json',
] as const

/**
 * Serialize a case into the durable six-file export payloads (no I/O).
 *
 * `case.json` keeps the case's own `language` field, which records the language
 * the case was created in; the language used to render `report.md` is decided by
 * the caller through `opts.language` (falling back to the case language), so a
 * case imported across a language boundary can still be exported in the
 * configured language.
 */
export function exportCaseFiles(
  scoutCase: ScoutCase,
  opts?: { language?: ScoutLanguage },
): Record<string, string> {
  const base = {
    schemaVersion: scoutCase.schemaVersion,
    caseId: scoutCase.caseId,
    title: scoutCase.title,
    language: scoutCase.language,
    decisionObjective: scoutCase.decisionObjective,
    subject: scoutCase.subject,
    role: scoutCase.role,
    decision: scoutCase.decision,
    decisionReason: scoutCase.decisionReason,
    ...(scoutCase.decisionReasonCode ? { decisionReasonCode: scoutCase.decisionReasonCode } : {}),
    interviewQuestions: scoutCase.interviewQuestions,
  }
  const events = scoutCase.events ?? []
  return {
    'case.json': `${JSON.stringify(base, null, 2)}\n`,
    'sources.json': `${JSON.stringify(scoutCase.sources, null, 2)}\n`,
    'claims.json': `${JSON.stringify(scoutCase.claims, null, 2)}\n`,
    'events.jsonl': events.length ? `${events.map(event => JSON.stringify(event)).join('\n')}\n` : '',
    'report.md': renderReport(scoutCase, opts),
    'report.json': `${JSON.stringify(buildReportJson(scoutCase, opts), null, 2)}\n`,
  }
}

/** Rebuild a case from the export payloads, validating structure. */
export function importCaseFromFiles(files: Record<string, string>): ScoutCase {
  // report.md and report.json are rendered companions: older or partial
  // archives without them still import, while the four data files are required.
  const missing = EXPORT_FILE_NAMES.filter(name => !(name in files) && name !== 'report.md' && name !== 'report.json')
  if (missing.length) throw new Error(`Missing export files: ${missing.join(', ')}`)
  const parseJson = (name: string): unknown => {
    try {
      return JSON.parse(files[name])
    } catch (error) {
      throw new Error(`Invalid ${name}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  const base = parseJson('case.json') as Record<string, unknown>
  if (base.schemaVersion !== 'dsh-scout.case.v0') {
    throw new Error(`Unsupported schema version: ${String(base.schemaVersion)}`)
  }
  if (!base.caseId || !base.subject || !base.role || !Array.isArray(base.interviewQuestions)) {
    throw new Error('Invalid case.json export')
  }
  const sources = parseJson('sources.json')
  const claims = parseJson('claims.json')
  if (!Array.isArray(sources) || !Array.isArray(claims)) {
    throw new Error('Invalid sources.json or claims.json export')
  }
  if (!sources.every(item => item && typeof item.sourceId === 'string' && typeof item.title === 'string')) {
    throw new Error('Invalid source entry in sources.json')
  }
  for (const [index, source] of (sources as ScoutSource[]).entries()) {
    if (!SOURCE_TYPES.includes(source.type)) {
      throw new Error(`Invalid source type at sources[${index}]: ${String(source.type)}`)
    }
    if (!EVIDENCE_LEVELS.includes(source.evidenceLevel)) {
      throw new Error(`Invalid evidence level at sources[${index}]: ${String(source.evidenceLevel)}`)
    }
  }
  if (!claims.every(item => item && typeof item.claimId === 'string' && typeof item.text === 'string' && typeof item.nextAction === 'string')) {
    throw new Error('Invalid claim entry in claims.json')
  }
  for (const [index, claim] of (claims as ScoutClaim[]).entries()) {
    if (!CLAIM_STATUSES.includes(claim.status)) {
      throw new Error(`Invalid claim status at claims[${index}]: ${String(claim.status)}`)
    }
    if (!CLAIM_DIMENSIONS.includes(claim.dimension)) {
      throw new Error(`Invalid claim dimension at claims[${index}]: ${String(claim.dimension)}`)
    }
    if (!CLAIM_IMPACTS.includes(claim.impact)) {
      throw new Error(`Invalid claim impact at claims[${index}]: ${String(claim.impact)}`)
    }
    if (!EVIDENCE_LEVELS.includes(claim.evidenceLevel)) {
      throw new Error(`Invalid claim evidence level at claims[${index}]: ${String(claim.evidenceLevel)}`)
    }
    if (!Array.isArray(claim.sourceIds) || !claim.sourceIds.every(id => typeof id === 'string')) {
      throw new Error(`Invalid claim sourceIds at claims[${index}]`)
    }
    if (claim.interviewQuestion !== undefined && typeof claim.interviewQuestion !== 'string') {
      throw new Error(`Invalid claim interviewQuestion at claims[${index}]`)
    }
  }
  const events: ScoutEvent[] = files['events.jsonl']?.trim()
    ? files['events.jsonl'].trim().split('\n').map(line => JSON.parse(line))
    : []
  if (!Array.isArray(events)) throw new Error('Invalid events.jsonl export')
  const decisionReasonCode = isDecisionReasonCode(base.decisionReasonCode)
    ? base.decisionReasonCode
    : undefined
  const subject = base.subject as ScoutCase['subject']
  return {
    schemaVersion: base.schemaVersion as 'dsh-scout.case.v0',
    caseId: base.caseId as string,
    title: base.title as string,
    language: typeof base.language === 'string' && base.language ? base.language : 'zh-CN',
    decisionObjective: base.decisionObjective as string,
    subject: {
      ...subject,
      identityStatus: isIdentityStatus(subject?.identityStatus)
        ? subject.identityStatus
        : 'needs_verification',
      identitySourceIds: Array.isArray(subject?.identitySourceIds)
        ? subject.identitySourceIds.filter((id): id is string => typeof id === 'string')
        : [],
    },
    role: base.role as ScoutCase['role'],
    decision: base.decision as Decision,
    decisionReason: base.decisionReason as string,
    ...(decisionReasonCode ? { decisionReasonCode } : {}),
    sources: sources as ScoutSource[],
    claims: claims as ScoutClaim[],
    interviewQuestions: base.interviewQuestions as string[],
    events,
  }
}

/** Render a side-by-side comparison report for two or more cases. */
export function renderComparison(cases: ScoutCase[], opts?: { language?: ScoutLanguage }): string {
  if (cases.length < 2) throw new Error('Comparison requires at least two cases')
  if (cases.length > 5) throw new Error('Comparison supports at most five cases')
  const language = reportLanguage(opts?.language, cases[0].language)
  const t = scoutStrings(language)
  const countByStatus = (scoutCase: ScoutCase) => scoutCase.claims.reduce<Record<string, number>>((counts, claim) => {
    counts[claim.status] = (counts[claim.status] ?? 0) + 1
    return counts
  }, {})
  const identityLabel = (scoutCase: ScoutCase) => scoutCase.subject.identityStatus === 'verified'
    ? t.comparison.identityVerified
    : scoutCase.subject.identityStatus === 'corroborated'
      ? t.comparison.identityCorroborated
      : t.comparison.identityUnverified
  const summaryLine = (scoutCase: ScoutCase) => {
    const counts = countByStatus(scoutCase)
    const identity = identityLabel(scoutCase)
    const countsText = Object.entries(counts)
      .map(([status, count]) => `${count} ${(t.statuses as Record<string, string>)[status] ?? status}`)
      .join(' / ')
    const countsSuffix = countsText
      ? formatScoutString(t.comparison.countsSuffix, { counts: countsText })
      : ''
    return formatScoutString(t.comparison.summary, {
      title: scoutCase.title,
      decision: scoutCase.decision,
      identity,
      claimCount: scoutCase.claims.length,
      countsSuffix,
    })
  }
  const compareTable = [
    t.comparison.tableHeader,
    t.comparison.tableSeparator,
    ...cases.map(scoutCase => formatScoutString(t.comparison.tableRow, {
      title: scoutCase.title,
      decision: scoutCase.decision,
      identity: scoutCase.subject.identityStatus === 'needs_verification'
        ? t.comparison.unverifiedMark
        : scoutCase.subject.identityStatus === 'corroborated'
          ? `⚠️ ${t.comparison.identityCorroborated}`
          : t.comparison.verifiedMark,
      claimCount: scoutCase.claims.length,
    })),
  ]
  const sections: string[] = []
  for (const scoutCase of cases) {
    const verified = byImpact(scoutCase.claims.filter(claim => claim.status === 'verified')).slice(0, 3)
    const open = byImpact(scoutCase.claims.filter(claim =>
      claim.impact !== 'informational' && claim.status !== 'verified',
    )).slice(0, 3)
    sections.push(
      formatScoutString(t.comparison.detailTitle, { title: scoutCase.title, caseId: scoutCase.caseId }),
      '',
      t.comparison.verifiedHeading,
      verified.length ? verified.map(claim => `- ${claim.text}`).join('\n') : t.comparison.noVerified,
      '',
      t.comparison.openHeading,
      open.length
        ? open.map(claim => formatScoutString(t.comparison.openItem, {
          impact: claim.impact,
          text: claim.text,
          nextAction: claim.nextAction,
        })).join('\n')
        : t.comparison.noOpen,
      '',
    )
  }
  const mergedQuestions: string[] = []
  const seen = new Set<string>()
  for (const scoutCase of cases) {
    for (const question of generateInterviewQuestions(scoutCase, { language })) {
      const key = question.trim()
      if (!key || seen.has(key)) continue
      seen.add(key)
      mergedQuestions.push(key)
      if (mergedQuestions.length >= 12) break
    }
    if (mergedQuestions.length >= 12) break
  }
  const completenessReports = cases.map(scoutCase => computeCompleteness(scoutCase))
  const completenessSection = [
    t.comparison.completenessHeading,
    '',
    t.comparison.completenessTableHeader,
    t.comparison.completenessTableSeparator,
    ...cases.map((scoutCase, index) => {
      const report = completenessReports[index]
      const gap = report.gaps.length ? gapText(report.gaps[0], t) : t.comparison.noGap
      return formatScoutString(t.comparison.completenessRow, {
        title: scoutCase.title.replace(/\|/g, '/'),
        score: report.score,
        grade: report.grade,
        verified: report.metrics.claimsVerified,
        open: report.metrics.claimsOpen,
        untouched: report.metrics.untouchedDimensions,
        gap: gap.replace(/\|/g, '/'),
      })
    }),
    '',
  ]
  const coverageSection = [
    t.comparison.coverageHeading,
    '',
    formatScoutString(t.comparison.coverageTableHeader, { cases: cases.map(scoutCase => scoutCase.caseId).join(' | ') }),
    formatScoutString(t.comparison.coverageTableSeparator, { separators: cases.map(() => '---').join('|') }),
    ...CLAIM_DIMENSIONS.map(dimension => formatScoutString(t.comparison.coverageRow, {
      dimension: t.dimensions[dimension],
      cells: cases.map(scoutCase => {
        const group = scoutCase.claims.filter(claim => claim.dimension === dimension)
        if (!group.length) return '—'
        const verified = group.filter(claim => claim.status === 'verified').length
        return `${verified}/${group.length - verified}`
      }).join(' | '),
    })),
    '',
  ]
  return [
    formatScoutString(t.comparison.title, { count: cases.length }),
    '',
    t.comparison.overviewHeading,
    '',
    ...cases.map(summaryLine),
    '',
    t.comparison.decisionTableHeading,
    '',
    ...compareTable,
    '',
    ...completenessSection,
    ...coverageSection,
    t.comparison.detailHeading,
    '',
    ...sections,
    t.comparison.questionsHeading,
    '',
    ...mergedQuestions.map(question => `- ${question}`),
    '',
    t.comparison.disclaimer,
    '',
  ].join('\n')
}

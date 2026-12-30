import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import z from '@deepseek-ai/schemastery'
import { createHash } from 'node:crypto'
import {
  addClaim,
  addSource,
  appendEvent,
  auditCase,
  buildReportJson,
  CLAIM_DIMENSIONS,
  CLAIM_IMPACTS,
  CLAIM_STATUSES,
  computeCoverage,
  computeCompleteness,
  createCase,
  decideCase,
  DEFAULT_AUTHORITY_HOST_SUFFIXES,
  EVIDENCE_LEVELS,
  EXPORT_FILE_NAMES,
  exportCaseFiles,
  REPORT_SCHEMA_VERSION,
  findSourceByUrl,
  generateInterviewQuestions,
  IDENTITY_FIELDS,
  importCaseFromFiles,
  inferEvidenceLevel,
  inferSourceType,
  isTrustedAuthorityUrl,
  renderComparison,
  renderReport,
  SOURCE_TYPES,
  verifyClaim,
  verifyIdentity,
  type ClaimDimension,
  type ClaimImpact,
  type ClaimStatus,
  type Decision,
  type EvidenceLevel,
  type IdentityField,
  type ScoutCase,
  type ScoutEvent,
  type ScoutSource,
  type SourceType,
  type AuditIssue,
  type CompletenessGap,
  type EvidenceAudit,
} from './model.js'
import {
  formatScoutString,
  isScoutLanguage,
  normalizeScoutLanguage,
  scoutStrings,
  type ScoutLanguage,
} from './i18n.js'

export const name = 'dsh-scout'
export const inject = ['tools']

/**
 * The version this source tree ships, stated as a literal.
 *
 * It is deliberately never read back from `package.json`. A release checklist
 * anchor only works when the version is asserted in two independent places: the
 * assertion compares this literal against the manifest, so a bump that updates
 * one and forgets the other fails the suite instead of shipping silently.
 * `tests/acceptance.test.mjs` pins this constant, `package.json` and the
 * `/scout status` output to the same string.
 *
 * Where this reaches a user: `runScoutCommand` prints it in `/scout status`.
 * It cannot be printed at load time — a plugin's log output is not visible in
 * any DSH surface (cordis only buffers it in memory), and a plugin that failed
 * to load never runs at all, so "is it loaded, and which version?" is answered
 * by the settings plugin list instead.
 */
export const PLUGIN_VERSION = '0.9.8'

export interface Config {
  /** Default directory for case exports; case files land under `<scoutDir>/<caseId>/`. */
  scoutDir?: string
  /** Persist the six-file export after every mutation when `scoutDir` is set. */
  autoPersist?: boolean
  /** Trusted authority host suffixes used by the E3 evidence policy. */
  authorityHostSuffixes?: readonly string[]
  /** Language used by the rendered report, comparison and interview questions. */
  language?: ScoutLanguage
}

export const Config = z.object({
  scoutDir: z.string().default('dsh-scout'),
  autoPersist: z.boolean().default(false),
  authorityHostSuffixes: z.array(z.string()).default([...DEFAULT_AUTHORITY_HOST_SUFFIXES]),
  language: z.union([z.const('zh-CN'), z.const('en')]).default('zh-CN'),
})

/* ------------------------------------------------------------------ *
 * Optional host services.
 *
 * Every service is resolved at its use site (or bound with `ctx.inject`
 * for one-time registrations), never snapshotted during `apply()`: a
 * service mounted later must still be usable, and a replaced provider
 * must not leave a stale reference behind.
 * ------------------------------------------------------------------ */

interface ScoutFsResolveOptions {
  cwd?: string
  signal?: unknown
}
interface ScoutFsTarget {
  targetKey: string
  displayPath: string
}
interface ScoutFsWriteOptions {
  createMode: number
}
interface ScoutFs {
  resolve(path: string, opts?: ScoutFsResolveOptions): Promise<ScoutFsTarget>
  readText(target: ScoutFsTarget, signal?: unknown): Promise<string>
  writeText(
    target: ScoutFsTarget,
    content: string,
    /**
     * DSH 0.4.1-alpha.1 moved this argument from an optional write guard to
     * required `FsWriteOptions` (`{ createMode }`). Older hosts read the same
     * object as an `expected` guard; without a `kind` field it is ignored, so
     * one shape works across the whole declared DSH range.
     */
    options?: ScoutFsWriteOptions,
    signal?: unknown,
    /**
     * Per-call sandbox policy. Confined filesystem backends
     * (`@deepseek-ai/dsh-fs-sandbox`) take the caller's resolved policy as
     * their fifth argument; omitting it falls back to the deployment default
     * workspace root and denies writes inside the session workspace.
     */
    sandboxPolicy?: unknown,
  ): Promise<unknown>
}
/** New export files are shared workspace dossiers, matching DSH's `0644` text default. */
const EXPORT_WRITE_OPTIONS: ScoutFsWriteOptions = { createMode: 0o644 }

/** The host's per-session sandbox policy service, when the deployment has one. */
interface ScoutSandboxPolicyService {
  resolve(request?: { session?: unknown }): unknown
}

interface ScoutWebSource {
  url: string
  title?: string
  snippet?: string
  publishedAt?: string
}
interface ScoutWebResult {
  content?: string
  sources: ScoutWebSource[]
  truncated: boolean
}
interface ScoutWeb {
  search(request: { query: string; maxResults?: number }, signal?: unknown): Promise<ScoutWebResult>
}

interface ScoutCommandInvocation {
  rawInput?: unknown
  agent?: { id?: unknown; session?: ScoutSessionLike }
  signal?: unknown
}
interface ScoutCommandResult {
  kind: 'success' | 'error'
  text?: string
}
interface ScoutCommands {
  register(definition: {
    name: string
    description: string
    handler(invocation: ScoutCommandInvocation): ScoutCommandResult | Promise<ScoutCommandResult>
  }): () => void
}
interface ScoutSkills {
  register(definition: {
    name: string
    description: string
    content: string
    whenToUse?: string
    /**
     * Provenance bucket. `SkillRegistration` omits only `invocation` and
     * `provider` from the full definition, so `source` stays required; the
     * registry defaults `provider` but never `source`.
     */
    source: string
    invocation?: { modelInvocable?: boolean; userInvocable?: boolean }
  }): () => void
}

/** Session/workspace facts reached through the (nullable) executing agent. */
interface ScoutSessionLike {
  header?: { cwd?: string }
}
interface ScoutAgentLike {
  id?: unknown
  session?: ScoutSessionLike
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

/**
 * A confinement refusal is the one export failure whose cause is not the
 * caller's input. Say what to change instead of echoing the sandbox mode text.
 */
const WRITE_DENIED_HINT =
  ' — the confined filesystem rejected this write: keep scoutDir/targetDir under an absolute writable path'
  + ' (session workspace or platform temp) and use a plugin build that forwards the per-call sandbox policy'
const withWriteHint = (message: string): string =>
  /FS_SANDBOX_DENIED|file access denied under/.test(message) ? `${message}${WRITE_DENIED_HINT}` : message

/* ------------------------------------------------------------------ *
 * Tool output contract (0.9.1)
 *
 * Mutation tools return the same structured envelope and render a compact
 * summary (<1 KB) instead of re-printing the whole case as JSON. The full
 * artifact stays behind `scout_report` / `scout_export`.
 * ------------------------------------------------------------------ */

type EnvelopeChangeKind =
  | 'case_started'
  | 'source_added'
  | 'source_updated'
  | 'sources_added'
  | 'claim_added'
  | 'claims_added'
  | 'identity_verified'
  | 'claim_verified'
  | 'case_imported'
  | 'case_rehydrated'

interface PersistView {
  persisted: boolean
  targetDir: string
  error?: string
  manifest?: ExportManifestEntry[]
  totalBytes?: number
}

interface ExportManifestEntry {
  name: string
  bytes: number
  sha256: string
}

interface EnvelopeView {
  ok: boolean
  caseId: string
  decision: Decision
  identity: ScoutCase['subject']['identityStatus']
  counts: { sources: number; claims: number; verified: number; open: number }
  completeness: { score: number; grade: 'A' | 'B' | 'C' | 'D'; gaps: CompletenessGap[]; gapText?: string }
  changed: { kind: EnvelopeChangeKind; ids: string[]; labels?: string[] }
  nextActions: string[]
  persist?: PersistView
  errors?: Array<{ url: string; error: string }>
  /** Present on `scout_import`: the directory the case was restored from. */
  sourceDir?: string
  /** Present on `scout_import`: whether the export carried a completion marker. */
  complete?: boolean
}

const IMPACT_RANK: Record<ClaimImpact, number> = { blocking: 0, material: 1, informational: 2 }
const EVIDENCE_RANK: Record<EvidenceLevel, number> = { E0: 0, E1: 1, E2: 2, E3: 3 }
const IDENTITY_SOURCE_TYPE_SET = new Set<SourceType>(['company_registry', 'regulator', 'official_filing'])

/** Up to three smallest next actions for open blocking/material claims. */
const deriveNextActions = (scoutCase: ScoutCase): string[] =>
  [...scoutCase.claims]
    .filter(claim => claim.impact !== 'informational' && claim.status !== 'verified')
    .sort((left, right) => IMPACT_RANK[left.impact] - IMPACT_RANK[right.impact])
    .map(claim => claim.nextAction.trim())
    .filter((action, index, all) => Boolean(action) && all.indexOf(action) === index)
    .slice(0, 3)

const capIds = (ids: string[], limit = 20): string[] =>
  ids.length > limit ? [...ids.slice(0, limit), `+${ids.length - limit} more`] : ids

/** Model-facing render budget for one mutation summary, in UTF-8 bytes. */
const MAX_RENDER_BYTES = 1024

/** Marks a clipped render. Its own byte cost is paid out of the same budget. */
const ELLIPSIS = '…'

/** Byte length of a JS string in UTF-8, without relying on Node globals. */
const utf8Length = (text: string): number => {
  let bytes = 0
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4
  }
  return bytes
}

/**
 * Hard cap so an oversized free-text field can never blow the render budget.
 * The returned string — including the ellipsis, whose UTF-8 cost is derived
 * rather than assumed — is never longer than `limit` bytes. Cutting stops on a
 * code-unit boundary; a lone surrogate left by slicing a pair still encodes as
 * 3 bytes, so the measured length stays the conservative one.
 */
const clampUtf8 = (text: string, limit: number): string => {
  if (utf8Length(text) <= limit) return text
  const suffixBytes = utf8Length(ELLIPSIS)
  let clipped = text
  while (clipped.length > 0 && utf8Length(clipped) > limit - suffixBytes) clipped = clipped.slice(0, -1)
  return `${clipped}${ELLIPSIS}`
}

/** Per-field cap applied before the whole-render cap. */
const clipField = (text: string, limit: number): string =>
  text.length > limit ? `${text.slice(0, limit - 1)}…` : text

const formatCompletenessGap = (gap: CompletenessGap, strings: ReturnType<typeof scoutStrings>): string =>
  formatScoutString(strings.report.completeness.gaps[gap.code], {
    count: gap.count ?? 0,
    dimension: gap.dimension ? strings.dimensions[gap.dimension] : '',
    days: gap.days ?? 0,
  })

const formatEnvelope = (value: EnvelopeView): string => {
  const { counts, changed } = value
  const sourceIds = changed.ids.filter(id => id.startsWith('src-'))
  const claimIds = changed.ids.filter(id => id.startsWith('claim-'))
  const otherIds = changed.ids.filter(id => !id.startsWith('src-') && !id.startsWith('claim-'))
  let changedLine: string
  if (sourceIds.length && claimIds.length) {
    const listed = [...sourceIds, ...claimIds].slice(0, 6).join(', ')
    changedLine = `changed: ${changed.kind} (+${sourceIds.length} sources, +${claimIds.length} claims: ${clipField(listed, 160)})`
  } else {
    changedLine = `changed: ${changed.kind}${changed.ids.length ? ` (${clipField(changed.ids.join(', '), 200)})` : ''}`
  }
  const lines = [
    `[${clipField(value.caseId, 80)}] ${value.decision} · identity ${value.identity} · sources ${counts.sources} / claims ${counts.claims} (verified ${counts.verified}, open ${counts.open})`,
    changedLine,
  ]
  lines.push(`complete: ${value.completeness.score}/100 (${value.completeness.grade})${value.completeness.gapText ? ` · ${clipField(value.completeness.gapText, 90)}` : ''}`)
  if (changed.labels?.length) {
    lines.push(`new: ${changed.labels.map(label => clipField(label, 80)).join(' · ')}`)
  }
  if (otherIds.length && (sourceIds.length || claimIds.length)) {
    lines.push(`other: ${clipField(otherIds.join(', '), 120)}`)
  }
  if (value.nextActions.length) {
    lines.push(`next: ${value.nextActions.map(action => clipField(action, 140)).join(' | ')}`)
  }
  if (value.persist) {
    lines.push(value.persist.persisted
      ? `persisted: ${clipField(value.persist.targetDir, 160)}`
      : `PERSIST FAILED (${clipField(value.persist.targetDir, 160)}): ${clipField(value.persist.error ?? 'unknown error', 160)}`)
  }
  if (value.errors?.length) {
    lines.push(`rejected: ${value.errors.length} item(s) — first: ${clipField(value.errors[0].error, 160)}`)
  }
  if (value.sourceDir) {
    lines.push(`imported from ${clipField(value.sourceDir, 160)} (complete: ${value.complete === true})`)
  }
  // The per-field caps keep this from triggering in practice; the whole-render
  // cap is the guarantee the gate asserts. `clampUtf8` already budgets for the
  // ellipsis it appends, so the call passes the budget itself — no slack magic
  // number that a later edit could shrink below the suffix cost.
  return clampUtf8(lines.join('\n'), MAX_RENDER_BYTES)
}

/** Envelope schema shared by every mutating tool. */
const completenessSchema = () => ({
  type: 'object' as const,
  additionalProperties: false,
  required: true as const,
  properties: {
    score: { type: 'integer' as const, required: true as const },
    grade: { type: 'string' as const, enum: ['A', 'B', 'C', 'D'], required: true as const },
    gaps: {
      type: 'array' as const,
      required: true as const,
      items: {
        type: 'object' as const,
        additionalProperties: false,
        properties: {
          code: { type: 'string' as const, required: true as const },
          count: { type: 'integer' as const },
          dimension: { type: 'string' as const, enum: [...CLAIM_DIMENSIONS] },
          days: { type: 'integer' as const },
        },
      },
    },
    gapText: { type: 'string' as const },
  },
})

const auditSchema = () => ({
  type: 'object' as const,
  additionalProperties: false,
  required: true as const,
  properties: {
    score: { type: 'integer' as const, required: true as const },
    grade: { type: 'string' as const, enum: ['A', 'B', 'C', 'D'], required: true as const },
    counts: {
      type: 'object' as const,
      additionalProperties: false,
      required: true as const,
      properties: {
        blocking: { type: 'integer' as const, required: true as const },
        material: { type: 'integer' as const, required: true as const },
        info: { type: 'integer' as const, required: true as const },
      },
    },
    issues: {
      type: 'array' as const,
      required: true as const,
      items: {
        type: 'object' as const,
        additionalProperties: false,
        properties: {
          code: { type: 'string' as const, required: true as const },
          severity: { type: 'string' as const, enum: ['blocking', 'material', 'info'], required: true as const },
          message: { type: 'string' as const, required: true as const },
          fix: { type: 'string' as const, required: true as const },
          refs: { type: 'array' as const, items: { type: 'string' as const }, required: true as const },
          count: { type: 'integer' as const },
          dimension: { type: 'string' as const, enum: [...CLAIM_DIMENSIONS] },
          days: { type: 'integer' as const },
        },
      },
    },
    fixes: { type: 'array' as const, items: { type: 'string' as const }, required: true as const },
  },
})

const mutationSchema = () => ({
  type: 'object' as const,
  additionalProperties: false,
  properties: {
    ok: { type: 'boolean' as const, required: true as const },
    caseId: { type: 'string' as const, required: true as const },
    decision: {
      type: 'string' as const,
      enum: ['PROCEED', 'VERIFY', 'STOP'],
      required: true as const,
    },
    identity: {
      type: 'string' as const,
      enum: ['verified', 'corroborated', 'needs_verification'],
      required: true as const,
    },
    counts: {
      type: 'object' as const,
      additionalProperties: false,
      required: true as const,
      properties: {
        sources: { type: 'integer' as const, required: true as const },
        claims: { type: 'integer' as const, required: true as const },
        verified: { type: 'integer' as const, required: true as const },
        open: { type: 'integer' as const, required: true as const },
      },
    },
    completeness: completenessSchema(),
    changed: {
      type: 'object' as const,
      additionalProperties: false,
      required: true as const,
      properties: {
        kind: {
          type: 'string' as const,
          enum: [
            'case_started',
            'source_added',
            'source_updated',
            'sources_added',
            'claim_added',
            'claims_added',
            'identity_verified',
            'claim_verified',
            'case_imported',
            'case_rehydrated',
          ],
          required: true as const,
        },
        ids: { type: 'array' as const, items: { type: 'string' as const }, required: true as const },
        labels: { type: 'array' as const, items: { type: 'string' as const } },
      },
    },
    nextActions: { type: 'array' as const, items: { type: 'string' as const }, required: true as const },
    persist: {
      type: 'object' as const,
      additionalProperties: false,
      properties: {
        persisted: { type: 'boolean' as const, required: true as const },
        targetDir: { type: 'string' as const, required: true as const },
        error: { type: 'string' as const },
        manifest: {
          type: 'array' as const,
          items: {
            type: 'object' as const,
            additionalProperties: false,
            properties: {
              name: { type: 'string' as const, required: true as const },
              bytes: { type: 'integer' as const, required: true as const },
              sha256: { type: 'string' as const, required: true as const },
            },
          },
        },
        totalBytes: { type: 'integer' as const },
      },
    },
    errors: {
      type: 'array' as const,
      items: {
        type: 'object' as const,
        additionalProperties: false,
        properties: {
          url: { type: 'string' as const, required: true as const },
          error: { type: 'string' as const, required: true as const },
        },
      },
    },
    sourceDir: { type: 'string' as const },
    complete: { type: 'boolean' as const },
  },
})

const mutationOutput = () => ({
  schema: mutationSchema(),
  render: (_args: unknown, value: EnvelopeView) => [
    { type: 'text' as const, text: formatEnvelope(value) },
  ],
})

export function apply(ctx: Context, config: Config = {}) {
  const cases = new Map<string, ScoutCase>()
  const caseKey = (caseId: string, agentId: unknown) => `${String(agentId ?? 'unscoped')}::${caseId}`
  const keyCaseId = (key: string) => key.slice(key.indexOf('::') + 2 || 0)

  const authoritySuffixes = config.authorityHostSuffixes ?? DEFAULT_AUTHORITY_HOST_SUFFIXES
  const defaultScoutDir = config.scoutDir?.replace(/\/+$/, '') || 'dsh-scout'
  const caseExportDir = (caseId: string) => `${defaultScoutDir}/${caseId}`

  /** Resolved once from validated config; every renderer and decision follows it. */
  const language: ScoutLanguage = normalizeScoutLanguage(config.language)
  const strings = scoutStrings(language)
  const summarizeCompleteness = (report: ReturnType<typeof computeCompleteness>) => {
    const firstGap = report.gaps[0]
    return {
      score: report.score,
      grade: report.grade,
      gaps: report.gaps.slice(0, 3),
      ...(firstGap ? { gapText: formatCompletenessGap(firstGap, strings) } : {}),
    }
  }

  /**
   * Case-authored copy (objective, fit question, curated interview questions) is
   * written in the language the case was created in. When this deployment
   * renders in another language, the still-untouched factory defaults are
   * swapped for this deployment's own defaults, so `case.json` never claims one
   * language while carrying another language's prose. A value the user edited
   * no longer equals a factory default and is deliberately left alone. Curated
   * interview questions follow the same rule entry by entry while the set still
   * has the factory length; a differently sized set is kept as authored.
   */
  const alignCaseDefaults = (scoutCase: ScoutCase): ScoutCase => {
    const declared = isScoutLanguage(scoutCase.language) ? scoutCase.language : undefined
    const source = scoutStrings(declared)
    if (source.language === strings.language) return scoutCase
    const swap = (current: string, from: string, to: string) => (current === from ? to : current)
    const curated = scoutCase.interviewQuestions ?? []
    const factory = source.defaults.interviewQuestions
    const target = strings.defaults.interviewQuestions
    // Entry-by-entry: a question the user edited no longer equals its factory
    // slot and is kept verbatim, while every untouched slot aligns. A set whose
    // length differs from the factory array is taken as fully user-authored and
    // preserved as a whole (there is no index to compare it against).
    const alignedQuestions = curated.length === factory.length
      ? curated.map((question, index) => (question === factory[index] ? target[index] : question))
      : curated
    return {
      ...scoutCase,
      decisionObjective: swap(
        scoutCase.decisionObjective,
        source.defaults.decisionObjective,
        strings.defaults.decisionObjective,
      ),
      role: {
        ...scoutCase.role,
        fitQuestion: swap(
          scoutCase.role.fitQuestion,
          source.defaults.fitQuestion,
          strings.defaults.fitQuestion,
        ),
      },
      interviewQuestions: alignedQuestions,
    }
  }

  const decide = (scoutCase: ScoutCase): ScoutCase => ({
    ...decideCase(alignCaseDefaults(scoutCase), { language }),
    // Keep the case's own label in sync with the language this deployment renders in.
    language,
  })
  const renderReportOf = (scoutCase: ScoutCase) => renderReport(scoutCase, { language })

  // Resolved per call so a later-mounted (or replaced) provider is honored.
  const fsService = () => ctx.get('fs') as ScoutFs | undefined
  const webService = () => ctx.get('web') as ScoutWeb | undefined
  const sandboxPolicyService = () => ctx.get('sandboxPolicy') as ScoutSandboxPolicyService | undefined
  const execCwd = (exec: unknown): string | undefined =>
    (exec as { agent?: ScoutAgentLike } | undefined)?.agent?.session?.header?.cwd

  /**
   * Resolve the caller session's sandbox policy for one filesystem write.
   *
   * A confined `fs` backend needs this as writeText's fifth argument; without
   * it the write is checked against the deployment-default workspace root
   * instead of the session's workspace, which denies every workspace export in
   * the desktop app. Deployments without a sandbox policy (plain `fs-local`)
   * simply pass `undefined` and behave as before.
   */
  const writePolicyFor = (exec: unknown): unknown => {
    const service = sandboxPolicyService()
    if (!service) return undefined
    try {
      const session = (exec as { agent?: ScoutAgentLike } | undefined)?.agent?.session
      return service.resolve(session ? { session } : {})
    } catch {
      return undefined
    }
  }

  const REQUIRED_DIMENSIONS_FOR_NEXT: readonly ClaimDimension[] = ['role_existence', 'reporting_line', 'mandate']

  /** Parse the optional identity field→source-id provenance map. */
  const parseIdentityFieldSources = (
    raw: unknown,
  ): Partial<Record<IdentityField, string[]>> | undefined => {
    if (typeof raw !== 'string' || !raw.trim()) return undefined
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch (error) {
      throw new Error(`Invalid fieldSources JSON: ${messageOf(error)}`)
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('fieldSources must be a JSON object mapping identity fields to source ids')
    }
    const record = parsed as Record<string, unknown>
    const result: Partial<Record<IdentityField, string[]>> = {}
    for (const field of IDENTITY_FIELDS) {
      const value = record[field]
      if (value === undefined || value === null) continue
      const values = Array.isArray(value)
        ? value.filter((item): item is string => typeof item === 'string')
        : typeof value === 'string'
          ? value.split(',')
          : []
      const ids = values.map(item => item.trim()).filter(Boolean)
      if (ids.length) result[field] = ids
    }
    return Object.keys(result).length ? result : undefined
  }

  /**
   * Next actions for the compact summary: claim-derived actions first, then a
   * state-derived fallback so a brand-new or source-only case still tells the
   * caller what to do next instead of printing no `next:` line at all.
   */
  const nextActionsFor = (scoutCase: ScoutCase): string[] => {
    const fromClaims = deriveNextActions(scoutCase)
    if (fromClaims.length) return fromClaims
    if (scoutCase.subject.identityStatus === 'needs_verification') {
      return [scoutCase.sources.length ? strings.nextActions.verifyIdentity : strings.nextActions.collectSources]
    }
    const missing = REQUIRED_DIMENSIONS_FOR_NEXT.find(dimension =>
      !scoutCase.claims.some(claim => claim.dimension === dimension && claim.status === 'verified'),
    )
    if (missing) {
      return [formatScoutString(strings.nextActions.missingDimension, {
        dimension: strings.dimensions[missing],
      })]
    }
    return scoutCase.claims.some(claim => claim.impact !== 'informational' && claim.status !== 'verified')
      ? []
      : [strings.nextActions.conclude]
  }

  const buildEnvelope = (
    scoutCase: ScoutCase,
    changed: { kind: EnvelopeChangeKind; ids: string[]; labels?: string[] },
    extras: { persist?: PersistView; errors?: Array<{ url: string; error: string }> } = {},
  ): EnvelopeView => {
    const verified = scoutCase.claims.filter(claim => claim.status === 'verified').length
    const completeness = summarizeCompleteness(computeCompleteness(scoutCase))
    return {
      ok: true,
      caseId: scoutCase.caseId,
      decision: scoutCase.decision,
      identity: scoutCase.subject.identityStatus,
      counts: {
        sources: scoutCase.sources.length,
        claims: scoutCase.claims.length,
        verified,
        open: scoutCase.claims.length - verified,
      },
      completeness,
      changed: {
        kind: changed.kind,
        ids: capIds(changed.ids),
        ...(changed.labels?.length ? { labels: changed.labels.slice(0, 3) } : {}),
      },
      nextActions: nextActionsFor(scoutCase),
      ...(extras.persist ? { persist: extras.persist } : {}),
      ...(extras.errors?.length ? { errors: extras.errors } : {}),
    }
  }

  const recordEvent = (
    scoutCase: ScoutCase,
    type: ScoutEvent['type'],
    detail: Record<string, unknown>,
  ) => {
    const events = scoutCase.events ?? []
    let n = events.length + 1
    let eventId = `evt-${n}`
    while (events.some(event => event.eventId === eventId)) {
      n += 1
      eventId = `evt-${n}`
    }
    return appendEvent(scoutCase, {
      eventId,
      type,
      at: new Date().toISOString(),
      detail,
    })
  }

  const registerSource = (scoutCase: ScoutCase, source: ScoutSource): ScoutCase =>
    recordEvent(addSource(scoutCase, source, authoritySuffixes), 'source_added', {
      sourceId: source.sourceId,
      type: source.type,
      title: source.title,
      url: source.url,
      evidenceLevel: source.evidenceLevel,
      ingested: true,
    })

  /**
   * Upgrade an already-registered source when the caller now states stronger
   * metadata. Re-registering the same URL used to silently drop the explicit
   * sourceType/evidenceLevel, which made "start with E2 aggregators, later get
   * the E3 official page" impossible. Only ever moves metadata upward unless an
   * explicit different type is asserted; an E3 upgrade still has to satisfy the
   * authority policy, so this cannot be used to bypass it.
   */
  const upgradeExistingSource = (
    scoutCase: ScoutCase,
    existing: ScoutSource,
    input: {
      type: SourceType
      evidenceLevel: EvidenceLevel
      title: string
      explicitType: boolean
      explicitLevel: boolean
      explicitTitle: boolean
    },
  ): { scoutCase: ScoutCase; source: ScoutSource; updated: boolean } => {
    const next: ScoutSource = { ...existing }
    let updated = false
    if (input.explicitLevel && EVIDENCE_RANK[input.evidenceLevel] > EVIDENCE_RANK[existing.evidenceLevel]) {
      next.evidenceLevel = input.evidenceLevel
      updated = true
    }
    if (input.explicitType && input.type !== existing.type) {
      next.type = input.type
      updated = true
    }
    if (input.explicitTitle && input.title && input.title !== existing.title) {
      next.title = input.title
      updated = true
    }
    if (!updated) return { scoutCase, source: existing, updated: false }
    if (
      next.evidenceLevel === 'E3'
      && (!IDENTITY_SOURCE_TYPE_SET.has(next.type) || !isTrustedAuthorityUrl(next.url, authoritySuffixes))
    ) {
      throw new Error('E3 sources require a supported registry, regulator, or official filing HTTPS origin')
    }
    const withSource = {
      ...scoutCase,
      sources: scoutCase.sources.map(item => (item.sourceId === existing.sourceId ? next : item)),
    }
    return {
      scoutCase: recordEvent(withSource, 'source_updated', {
        sourceId: existing.sourceId,
        from: { type: existing.type, evidenceLevel: existing.evidenceLevel, title: existing.title },
        to: { type: next.type, evidenceLevel: next.evidenceLevel, title: next.title },
      }),
      source: next,
      updated: true,
    }
  }

  /* -------------------------------------------------------------- *
   * Durable export
   *
   * Order is "record the event, then write": the persisted
   * `events.jsonl` must contain the export event it belongs to.
   * A completion marker is written last so a torn export is
   * distinguishable from a corrupt one.
   * -------------------------------------------------------------- */

  const EXPORT_MARKER_FILE = 'export.complete.json'
  const EXPORT_MARKER_SCHEMA = 'dsh-scout.export.v1'

  const directoryOf = (displayPath: string): string => {
    const cut = displayPath.lastIndexOf('/')
    return cut > 0 ? displayPath.slice(0, cut) : displayPath
  }

  /**
   * Write the six payload files plus the completion marker.
   *
   * The marker is invalidated *before* the payload is touched and only
   * re-asserted after every payload file landed, so an interrupted export can
   * never leave a stale `complete: true` beside mixed-generation files.
   */
  const persistFiles = async (
    scoutCase: ScoutCase,
    targetDir: string,
    fs: ScoutFs,
    cwd: string | undefined,
    signal: unknown,
    sandboxPolicy: unknown = undefined,
  ): Promise<PersistView> => {
    try {
      const files = exportCaseFiles(scoutCase, { language })
      const marker = (
        complete: boolean,
        integrity?: { files: ExportManifestEntry[]; totalBytes: number },
      ) => `${JSON.stringify({
        schemaVersion: EXPORT_MARKER_SCHEMA,
        caseId: scoutCase.caseId,
        complete,
        files: [...EXPORT_FILE_NAMES],
        eventCount: (scoutCase.events ?? []).length,
        ...(complete && integrity
          ? {
            integrity: {
              algorithm: 'sha256',
              files: integrity.files,
              totalBytes: integrity.totalBytes,
            },
          }
          : {}),
      }, null, 2)}\n`
      let absoluteDir: string | undefined
      const manifest = new Map<string, ExportManifestEntry>()
      const write = async (fileName: string, content: string) => {
        const target = await fs.resolve(`${targetDir}/${fileName}`, { cwd, signal })
        if (typeof target?.displayPath === 'string') absoluteDir = directoryOf(target.displayPath)
        await fs.writeText(target, content, EXPORT_WRITE_OPTIONS, signal, sandboxPolicy)
        const bytes = Buffer.byteLength(content, 'utf8')
        manifest.set(fileName, {
          name: fileName,
          bytes,
          sha256: createHash('sha256').update(content, 'utf8').digest('hex'),
        })
      }
      await write(EXPORT_MARKER_FILE, marker(false))
      const payloadManifest: ExportManifestEntry[] = []
      for (const fileName of EXPORT_FILE_NAMES) {
        await write(fileName, files[fileName])
        payloadManifest.push(manifest.get(fileName)!)
      }
      // The final marker carries the hashes of the six payload files. The
      // marker cannot hash itself; it is the trust anchor left on disk so the
      // export can still be checked after the tool result has left context.
      await write(EXPORT_MARKER_FILE, marker(true, {
        files: payloadManifest,
        totalBytes: payloadManifest.reduce((total, entry) => total + entry.bytes, 0),
      }))
      const entries = [...manifest.values()]
      return {
        persisted: true,
        targetDir: absoluteDir ?? targetDir,
        manifest: entries,
        totalBytes: entries.reduce((total, entry) => total + entry.bytes, 0),
      }
    } catch (error) {
      return { persisted: false, targetDir, error: withWriteHint(messageOf(error)) }
    }
  }

  /**
   * Persist a case for one tool call. On success the returned case carries
   * the `case_exported` event that the written `events.jsonl` also has; on
   * failure the event is dropped and the error is surfaced to the caller.
   */
  const exportCase = async (
    scoutCase: ScoutCase,
    targetDir: string,
    fs: ScoutFs,
    cwd: string | undefined,
    signal: unknown,
    auto: boolean,
    sandboxPolicy: unknown = undefined,
  ): Promise<{ scoutCase: ScoutCase; persist: PersistView }> => {
    const withEvent = recordEvent(scoutCase, 'case_exported', { targetDir, auto })
    const persist = await persistFiles(withEvent, targetDir, fs, cwd, signal, sandboxPolicy)
    return { scoutCase: persist.persisted ? withEvent : scoutCase, persist }
  }

  const maybePersist = async (
    scoutCase: ScoutCase,
    exec: unknown,
  ): Promise<{ scoutCase: ScoutCase; persist?: PersistView }> => {
    if (!config.autoPersist) return { scoutCase }
    const fs = fsService()
    if (!fs) {
      return {
        scoutCase,
        persist: {
          persisted: false,
          targetDir: caseExportDir(scoutCase.caseId),
          error: 'Filesystem service is unavailable in this host',
        },
      }
    }
    return exportCase(
      scoutCase,
      caseExportDir(scoutCase.caseId),
      fs,
      execCwd(exec),
      (exec as { signal?: unknown } | undefined)?.signal,
      true,
      writePolicyFor(exec),
    )
  }

  /* -------------------------------------------------------------- *
   * Case lookup with lazy rehydration
   * -------------------------------------------------------------- */

  const readExportFiles = async (
    sourceDir: string,
    fs: ScoutFs,
    cwd: string | undefined,
    signal: unknown,
  ): Promise<Record<string, string>> => {
    const files: Record<string, string> = {}
    for (const fileName of ['case.json', 'sources.json', 'claims.json', 'events.jsonl']) {
      const target = await fs.resolve(`${sourceDir}/${fileName}`, { cwd, signal })
      files[fileName] = await fs.readText(target, signal)
    }
    return files
  }

  /**
   * Read the completion marker. Existence is not enough: the marker is
   * written with `complete: false` before an export starts, so a stale marker
   * left by an interrupted export must not be read as a finished one.
   */
  const readCompletionMarker = async (
    sourceDir: string,
    fs: ScoutFs,
    cwd: string | undefined,
    signal: unknown,
  ): Promise<boolean> => {
    try {
      const raw = await fs.readText(await fs.resolve(`${sourceDir}/${EXPORT_MARKER_FILE}`, { cwd, signal }), signal)
      const parsed = JSON.parse(raw) as { complete?: unknown } | null
      return parsed?.complete === true
    } catch {
      return false
    }
  }

  /**
   * Restore a case from `<scoutDir>/<caseId>/` when the cache misses.
   *
   * Only a completed export is rehydrated: an interrupted one is reported by
   * `scout_import` (which returns `complete: false`) rather than silently
   * becoming this session's case state. Exports written before 0.9.1 have no
   * marker at all and must be restored explicitly with `scout_import`.
   */
  const rehydrate = async (
    caseId: string,
    key: string,
    fs: ScoutFs,
    cwd: string | undefined,
    signal: unknown,
  ): Promise<ScoutCase | undefined> => {
    const sourceDir = caseExportDir(caseId)
    try {
      if (!(await readCompletionMarker(sourceDir, fs, cwd, signal))) return undefined
      const restored = importCaseFromFiles(await readExportFiles(sourceDir, fs, cwd, signal))
      if (restored.caseId !== caseId) return undefined
      const nextCase = decide(recordEvent(restored, 'case_rehydrated', { sourceDir }))
      cases.set(key, nextCase)
      return nextCase
    } catch {
      return undefined
    }
  }

  const requireCase = async (key: string, exec: unknown): Promise<ScoutCase> => {
    const existing = cases.get(key)
    if (existing) return existing
    const caseId = keyCaseId(key)
    const fs = fsService()
    if (fs) {
      const restored = await rehydrate(caseId, key, fs, execCwd(exec), (exec as { signal?: unknown } | undefined)?.signal)
      if (restored) return restored
    }
    const known = [...cases.keys()]
      .filter(entry => entry.startsWith(`${String((exec as { agent?: ScoutAgentLike } | undefined)?.agent?.id ?? 'unscoped')}::`))
      .map(entry => keyCaseId(entry))
    throw new Error(
      `Unknown case: ${caseId}. No in-memory case and no restorable export at ${caseExportDir(caseId)}.`
      + (known.length ? ` Known cases in this session: ${known.join(', ')}.` : '')
      + ' Use scout_start to create it or scout_import to restore it from a directory.',
    )
  }

  /* -------------------------------------------------------------- *
   * Tools
   * -------------------------------------------------------------- */

  ctx.effect(function* registerScoutTools() {
    yield () => cases.clear()

    yield ctx.tools.register(defineTool({
      name: 'scout_start',
      description: 'Start a company and job due-diligence case. The initial decision is VERIFY until identity evidence is confirmed. Returns a compact status summary; use scout_report for the full report.',
      parameters: {
        caseId: { type: 'string', required: true, description: 'Stable case identifier (1-64 chars: letters, digits, dot, underscore, hyphen).' },
        companyName: { type: 'string', required: true, description: 'Company or brand name to investigate. Prefer the full legal name when known - it removes same-name ambiguity.' },
        roleTitle: { type: 'string', required: true, description: 'Role title to evaluate.' },
        location: { type: 'string', required: true, description: 'Job location, or an empty string if unknown.' },
        overwrite: { type: 'boolean', description: 'Allow starting a case whose completed export already exists on disk (default false refuses, to protect data).' },
      },
      output: mutationOutput(),
      async execute(args, exec) {
        const caseId = args.caseId.trim()
        if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(caseId)) {
          throw new Error('Invalid caseId: use 1-64 characters from [A-Za-z0-9._-], starting with a letter or digit')
        }
        if (!args.companyName.trim()) throw new Error('companyName must not be blank')
        if (!args.roleTitle.trim()) throw new Error('roleTitle must not be blank')
        const key = caseKey(caseId, exec.agent?.id)
        if (cases.has(key)) throw new Error(`Case already exists: ${caseId}`)
        if (!args.overwrite) {
          const fs = fsService()
          if (fs) {
            const sourceDir = caseExportDir(caseId)
            let exists = false
            try {
              exists = await readCompletionMarker(sourceDir, fs, execCwd(exec), exec.signal)
            } catch {
              exists = false
            }
            if (exists) {
              throw new Error(
                `A completed export already exists at ${sourceDir}. Use scout_import to restore it, pick another caseId, `
                + 'or pass overwrite:true to replace it',
              )
            }
          }
        }
        let nextCase = recordEvent(createCase({
          caseId,
          companyName: args.companyName.trim(),
          roleTitle: args.roleTitle.trim(),
          location: args.location?.trim() || undefined,
          language,
        }), 'case_started', {
          companyName: args.companyName.trim(),
          roleTitle: args.roleTitle.trim(),
          location: args.location?.trim() || null,
          overwrite: args.overwrite === true,
        })
        const persisted = await maybePersist(nextCase, exec)
        nextCase = persisted.scoutCase
        cases.set(key, nextCase)
        return buildEnvelope(nextCase, { kind: 'case_started', ids: [nextCase.caseId] }, { persist: persisted.persist })
      },
    }))

    yield ctx.tools.register(defineTool({
      name: 'scout_add_claim',
      description: 'Add a sourced or explicitly unverified claim to an active dsh-scout case. Returns a compact status summary; use scout_report for the full ledger.',
      parameters: {
        caseId: { type: 'string', required: true, description: 'Existing case identifier.' },
        claimId: { type: 'string', required: true, description: 'Stable claim identifier.' },
        text: { type: 'string', required: true, description: 'Claim text.' },
        status: { type: 'string', enum: CLAIM_STATUSES, required: true, description: 'Claim verification status.' },
        evidenceLevel: { type: 'string', enum: EVIDENCE_LEVELS, required: true, description: 'Source quality from E0 to E3.' },
        dimension: { type: 'string', enum: CLAIM_DIMENSIONS, required: true, description: 'Due-diligence dimension this claim belongs to.' },
        impact: { type: 'string', enum: CLAIM_IMPACTS, required: true, description: 'Decision impact: blocking, material, or informational.' },
        sourceIds: { type: 'string', required: true, description: 'Comma-separated source identifiers; empty when there is no source.' },
        confidenceNote: { type: 'string', required: true, description: 'Why the current evidence supports this status and level.' },
        nextAction: { type: 'string', required: true, description: 'Smallest next action to verify or use the claim.' },
        interviewQuestion: { type: 'string', description: 'Optional interview question this claim implies. Only these (plus curated questions) feed the interview question list; nextAction never does.' },
      },
      output: mutationOutput(),
      async execute(args, exec) {
        const key = caseKey(args.caseId, exec.agent?.id)
        const scoutCase = await requireCase(key, exec)
        const interviewQuestion = typeof args.interviewQuestion === 'string' ? args.interviewQuestion.trim() : ''
        let nextCase = recordEvent(decide(addClaim(scoutCase, {
          claimId: args.claimId,
          text: args.text,
          status: args.status,
          evidenceLevel: args.evidenceLevel,
          dimension: args.dimension,
          impact: args.impact,
          sourceIds: args.sourceIds ? args.sourceIds.split(',').map(value => value.trim()).filter(Boolean) : [],
          confidenceNote: args.confidenceNote,
          nextAction: args.nextAction,
          ...(interviewQuestion ? { interviewQuestion } : {}),
        })), 'claim_added', {
          claimId: args.claimId,
          status: args.status,
          evidenceLevel: args.evidenceLevel,
          dimension: args.dimension,
          impact: args.impact,
        })
        const persisted = await maybePersist(nextCase, exec)
        nextCase = persisted.scoutCase
        cases.set(key, nextCase)
        return buildEnvelope(nextCase, { kind: 'claim_added', ids: [args.claimId] }, { persist: persisted.persist })
      },
    }))

    yield ctx.tools.register(defineTool({
      name: 'scout_ingest',
      description: 'Batch-register collected research results as sources, optionally drafting claims from each item. itemsJson is a JSON array of { url, title?, sourceType?, evidenceLevel?, claim? }; claim is { text, dimension, impact?, status?, evidenceLevel?, interviewQuestion?, nextAction?, confidenceNote? } with status defaulting to reported, impact to material, evidence level to the source level, and nextAction/confidenceNote defaulting to the ingest placeholder when omitted. Source type and evidence level are inferred from the URL when omitted (official registry/regulator origins map to E3, app stores to company_official, job platforms to job_posting, Chinese registry aggregators to public_database; unknown to other). A URL already registered for the case is reused; when this item states a stronger evidenceLevel (or a different explicit sourceType/title) the existing source is upgraded and a source_updated event is recorded. Re-ingesting the same claim text (same dimension/impact) is a no-op instead of a duplicate. Individual invalid items or rejected claims are reported in errors without aborting the batch.',
      parameters: {
        caseId: { type: 'string', required: true, description: 'Existing case identifier.' },
        itemsJson: { type: 'string', required: true, description: 'JSON array of collected source items.' },
      },
      output: mutationOutput(),
      async execute(args, exec) {
        const key = caseKey(args.caseId, exec.agent?.id)
        let scoutCase = await requireCase(key, exec)
        let items: Array<{ url?: unknown; title?: unknown; sourceType?: unknown; evidenceLevel?: unknown; claim?: unknown }>
        try {
          const parsed = JSON.parse(args.itemsJson)
          if (!Array.isArray(parsed)) throw new Error('itemsJson must be a JSON array')
          items = parsed
        } catch (error) {
          throw new Error(`Invalid itemsJson: ${messageOf(error)}`)
        }
        const added: string[] = []
        const updatedIds: string[] = []
        const sourceLabels: string[] = []
        const failures: Array<{ url: string; error: string }> = []
        let nextId = (scoutCase.sources.length ?? 0) + 1
        let nextClaimId = (scoutCase.claims.length ?? 0) + 1
        for (const rawItem of items) {
          const itemUrl = () =>
            rawItem && typeof rawItem === 'object' && typeof (rawItem as Record<string, unknown>).url === 'string'
              ? ((rawItem as Record<string, unknown>).url as string)
              : String((rawItem as Record<string, unknown> | null)?.url ?? rawItem ?? '')
          try {
            if (!rawItem || typeof rawItem !== 'object') {
              failures.push({ url: String(rawItem ?? ''), error: 'item must be an object' })
              continue
            }
            const item = rawItem as Record<string, unknown>
            const url = typeof item.url === 'string' ? item.url.trim() : ''
            if (!url) {
              failures.push({ url: String(item.url ?? ''), error: 'url is required' })
              continue
            }
            const explicitType = typeof item.sourceType === 'string' && SOURCE_TYPES.includes(item.sourceType as SourceType)
              ? item.sourceType as SourceType
              : undefined
            const explicitLevel = typeof item.evidenceLevel === 'string' && EVIDENCE_LEVELS.includes(item.evidenceLevel as EvidenceLevel)
              ? item.evidenceLevel as EvidenceLevel
              : undefined
            if (item.sourceType !== undefined && item.sourceType !== null && !explicitType) {
              failures.push({ url, error: `invalid sourceType: ${String(item.sourceType)}` })
              continue
            }
            if (item.evidenceLevel !== undefined && item.evidenceLevel !== null && !explicitLevel) {
              failures.push({ url, error: `invalid evidenceLevel: ${String(item.evidenceLevel)}` })
              continue
            }
            const typeGuess = inferSourceType(url, explicitType, authoritySuffixes)
            const levelGuess = inferEvidenceLevel(url, typeGuess.type, explicitLevel, authoritySuffixes)
            const existing = findSourceByUrl(scoutCase, url)
            let source: ScoutSource
            if (existing) {
              const title = typeof item.title === 'string' && item.title.trim() ? item.title.trim() : ''
              const upgraded = upgradeExistingSource(scoutCase, existing, {
                type: typeGuess.type,
                evidenceLevel: levelGuess.evidenceLevel,
                title,
                explicitType: item.sourceType !== undefined && item.sourceType !== null,
                explicitLevel: item.evidenceLevel !== undefined && item.evidenceLevel !== null,
                explicitTitle: Boolean(title),
              })
              scoutCase = upgraded.scoutCase
              source = upgraded.source
              if (upgraded.updated) updatedIds.push(source.sourceId)
            } else {
              let sourceId = `src-${nextId}`
              while (scoutCase.sources.some(candidate => candidate.sourceId === sourceId)) {
                nextId += 1
                sourceId = `src-${nextId}`
              }
              nextId += 1
              const title = typeof item.title === 'string' && item.title.trim() ? item.title.trim() : url
              source = {
                sourceId,
                type: typeGuess.type,
                title,
                url,
                capturedAt: new Date().toISOString(),
                evidenceLevel: levelGuess.evidenceLevel,
                status: 'captured',
              }
              scoutCase = registerSource(scoutCase, source)
              sourceLabels.push(title)
            }
            added.push(source.sourceId)
            const rawClaim = item.claim
            if (rawClaim !== undefined && rawClaim !== null) {
              if (typeof rawClaim !== 'object') {
                failures.push({ url, error: 'claim must be an object' })
              } else {
                const claimDraft = rawClaim as Record<string, unknown>
                const text = typeof claimDraft.text === 'string' && claimDraft.text.trim() ? claimDraft.text.trim() : ''
                const dimension = typeof claimDraft.dimension === 'string' && CLAIM_DIMENSIONS.includes(claimDraft.dimension as ClaimDimension)
                  ? claimDraft.dimension as ClaimDimension
                  : undefined
                const claimIssues: string[] = []
                const hasStatus = claimDraft.status !== undefined && claimDraft.status !== null
                const status = hasStatus && typeof claimDraft.status === 'string' && CLAIM_STATUSES.includes(claimDraft.status as ClaimStatus)
                  ? claimDraft.status as ClaimStatus
                  : undefined
                if (hasStatus && !status) claimIssues.push(`invalid claim.status: ${String(claimDraft.status)}`)
                const hasImpact = claimDraft.impact !== undefined && claimDraft.impact !== null
                const impact = hasImpact && typeof claimDraft.impact === 'string' && CLAIM_IMPACTS.includes(claimDraft.impact as ClaimImpact)
                  ? claimDraft.impact as ClaimImpact
                  : undefined
                if (hasImpact && !impact) claimIssues.push(`invalid claim.impact: ${String(claimDraft.impact)}`)
                const hasClaimLevel = claimDraft.evidenceLevel !== undefined && claimDraft.evidenceLevel !== null
                const claimLevel = hasClaimLevel && typeof claimDraft.evidenceLevel === 'string' && EVIDENCE_LEVELS.includes(claimDraft.evidenceLevel as EvidenceLevel)
                  ? claimDraft.evidenceLevel as EvidenceLevel
                  : undefined
                if (hasClaimLevel && !claimLevel) claimIssues.push(`invalid claim.evidenceLevel: ${String(claimDraft.evidenceLevel)}`)
                if (!text) claimIssues.push('claim.text is required')
                if (!dimension) claimIssues.push(`invalid claim.dimension: ${String(claimDraft.dimension)}`)
                if (claimIssues.length) {
                  failures.push({ url, error: `claim rejected: ${claimIssues.join('; ')}` })
                } else {
                  const impactValue = impact ?? 'material'
                  const interviewQuestion = typeof claimDraft.interviewQuestion === 'string' && claimDraft.interviewQuestion.trim()
                    ? claimDraft.interviewQuestion.trim()
                    : undefined
                  const draftNextAction = typeof claimDraft.nextAction === 'string' && claimDraft.nextAction.trim()
                    ? claimDraft.nextAction.trim()
                    : undefined
                  const draftConfidenceNote = typeof claimDraft.confidenceNote === 'string' && claimDraft.confidenceNote.trim()
                    ? claimDraft.confidenceNote.trim()
                    : undefined
                  const duplicate = scoutCase.claims.find(candidate =>
                    candidate.text.trim() === text
                    && candidate.dimension === dimension
                    && candidate.impact === impactValue,
                  )
                  if (duplicate) {
                    // Re-running the same batch must not double the ledger.
                  } else {
                    let claimId = `claim-${nextClaimId}`
                    while (scoutCase.claims.some(candidate => candidate.claimId === claimId)) {
                      nextClaimId += 1
                      claimId = `claim-${nextClaimId}`
                    }
                    nextClaimId += 1
                    try {
                      scoutCase = recordEvent(addClaim(scoutCase, {
                        claimId,
                        text,
                        status: status ?? 'reported',
                        evidenceLevel: claimLevel ?? source.evidenceLevel,
                        dimension: dimension as ClaimDimension,
                        impact: impactValue,
                        sourceIds: [source.sourceId],
                        confidenceNote: draftConfidenceNote ?? formatScoutString(strings.ingest.autoConfidenceNote, { sourceId: source.sourceId }),
                        nextAction: draftNextAction ?? strings.ingest.autoNextAction,
                        ...(interviewQuestion ? { interviewQuestion } : {}),
                      }), 'claim_added', {
                        claimId,
                        status: status ?? 'reported',
                        evidenceLevel: claimLevel ?? source.evidenceLevel,
                        dimension: dimension as ClaimDimension,
                        impact: impactValue,
                        text,
                        sourceIds: [source.sourceId],
                        ingested: true,
                      })
                      added.push(claimId)
                    } catch (error) {
                      failures.push({ url, error: `claim rejected: ${messageOf(error)}` })
                    }
                  }
                }
              }
            }
          } catch (error) {
            failures.push({ url: itemUrl(), error: messageOf(error) })
          }
        }
        scoutCase = decide(scoutCase)
        const persisted = await maybePersist(scoutCase, exec)
        scoutCase = persisted.scoutCase
        cases.set(key, scoutCase)
        return buildEnvelope(
          scoutCase,
          {
            kind: updatedIds.length && !added.some(id => id.startsWith('claim-')) ? 'source_updated' : 'sources_added',
            ids: added,
            ...(sourceLabels.length ? { labels: sourceLabels } : {}),
          },
          { persist: persisted.persist, errors: failures },
        )
      },
    }))

    yield ctx.tools.register(defineTool({
      name: 'scout_search',
      description: 'Run a web search through the DSH web provider and auto-register the result URLs as sources for the case (type and evidence level inferred per URL; a URL already registered for the case is reused). Optionally limits how many results are registered.',
      parameters: {
        caseId: { type: 'string', required: true, description: 'Existing case identifier.' },
        query: { type: 'string', required: true, description: 'Search query to run through the web provider.' },
        limit: { type: 'number', description: 'Maximum number of search results to register (default 5, capped at 10).' },
      },
      output: mutationOutput(),
      async execute(args, exec) {
        const web = webService()
        if (!web) throw new Error('Web search service is unavailable in this host')
        const key = caseKey(args.caseId, exec.agent?.id)
        let scoutCase = await requireCase(key, exec)
        const parsedLimit = Math.trunc(args.limit ?? 5)
        const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 10) : 5
        const result = await web.search({ query: args.query, maxResults: limit }, exec.signal)
        const added: string[] = []
        const labels: string[] = []
        const failures: Array<{ url: string; error: string }> = []
        const items = Array.isArray(result.sources) ? result.sources : []
        if (!Array.isArray(result.sources)) {
          failures.push({ url: '', error: 'search provider returned a non-array sources field' })
        }
        const hostOf = (value: string) => {
          try {
            return new URL(value).hostname
          } catch {
            return ''
          }
        }
        let nextId = (scoutCase.sources.length ?? 0) + 1
        items.forEach((item, index) => {
          if (!item || typeof item !== 'object') {
            failures.push({ url: '', error: `search result ${index} must be an object` })
            return
          }
          const url = typeof item.url === 'string' ? item.url.trim() : ''
          if (!url) {
            failures.push({ url: '', error: `search result ${index} missing url` })
            return
          }
          try {
            const existing = findSourceByUrl(scoutCase, url)
            if (existing) {
              added.push(existing.sourceId)
              return
            }
            const typeGuess = inferSourceType(url, undefined, authoritySuffixes)
            const levelGuess = inferEvidenceLevel(url, typeGuess.type, undefined, authoritySuffixes)
            let sourceId = `src-${nextId}`
            while (scoutCase.sources.some(candidate => candidate.sourceId === sourceId)) {
              nextId += 1
              sourceId = `src-${nextId}`
            }
            nextId += 1
            const title = typeof item.title === 'string' && item.title.trim() ? item.title.trim() : url
            scoutCase = registerSource(scoutCase, {
              sourceId,
              type: typeGuess.type,
              title,
              url,
              capturedAt: new Date().toISOString(),
              evidenceLevel: levelGuess.evidenceLevel,
              status: 'captured',
            })
            added.push(sourceId)
            labels.push(`${title} · ${hostOf(url)}`)
          } catch (error) {
            failures.push({ url, error: messageOf(error) })
          }
        })
        scoutCase = decide(scoutCase)
        const persisted = await maybePersist(scoutCase, exec)
        scoutCase = persisted.scoutCase
        cases.set(key, scoutCase)
        return buildEnvelope(
          scoutCase,
          { kind: 'sources_added', ids: added, ...(labels.length ? { labels } : {}) },
          { persist: persisted.persist, errors: failures },
        )
      },
    }))

    yield ctx.tools.register(defineTool({
      name: 'scout_compare',
      description: 'Render a side-by-side comparison report for two to five existing cases (decision, identity status, verified conclusions, open risks, and merged interview questions).',
      parameters: {
        caseIds: { type: 'string', required: true, description: 'Comma-separated case identifiers; at least two, at most five.' },
      },
      output: {
        schema: {
          type: 'object' as const,
          additionalProperties: false,
          properties: {
            caseIds: {
              type: 'array' as const,
              items: { type: 'string' as const },
              required: true as const,
            },
            report: { type: 'string' as const, required: true as const },
          },
        },
        render: (_args: unknown, value: { report: string }) => [
          { type: 'text' as const, text: value.report },
        ],
      },
      async execute(args, exec) {
        const agentId = exec.agent?.id
        const rawIds = args.caseIds.split(',').map(value => value.trim()).filter(Boolean)
        if (rawIds.length === 0) throw new Error('No case ids provided')
        const caseIds = [...new Set(rawIds)]
        if (caseIds.length < 2) throw new Error('Comparison requires at least two distinct case ids')
        const compared = []
        for (const caseId of caseIds) {
          compared.push(await requireCase(caseKey(caseId, agentId), exec))
        }
        return { caseIds, report: renderComparison(compared, { language }) }
      },
    }))

    yield ctx.tools.register(defineTool({
      name: 'scout_report',
      description: 'Render the full evidence-bounded report for a dsh-scout case. This is the only tool that returns the complete artifact; mutation tools return compact summaries.',
      parameters: {
        caseId: { type: 'string', required: true, description: 'Existing case identifier.' },
      },
      output: {
        schema: {
          type: 'object' as const,
          additionalProperties: false,
          properties: {
            caseId: { type: 'string' as const, required: true as const },
            decision: {
              type: 'string' as const,
              enum: ['PROCEED', 'VERIFY', 'STOP'],
              required: true as const,
            },
            report: { type: 'string' as const, required: true as const },
            completeness: completenessSchema(),
            audit: auditSchema(),
            reportJson: {
              type: 'object' as const,
              additionalProperties: true,
              required: true as const,
            },
            coverage: {
              type: 'array' as const,
              required: true as const,
              items: {
                type: 'object' as const,
                additionalProperties: false,
                properties: {
                  dimension: {
                    type: 'string' as const,
                    enum: [...CLAIM_DIMENSIONS],
                    required: true as const,
                  },
                  verified: { type: 'integer' as const, required: true as const },
                  open: { type: 'integer' as const, required: true as const },
                  untouched: { type: 'boolean' as const, required: true as const },
                },
              },
            },
          },
        },
        render: (_args: unknown, value: { report: string }) => [
          { type: 'text' as const, text: value.report },
        ],
      },
      async execute(args, exec) {
        const key = caseKey(args.caseId, exec.agent?.id)
        const scoutCase = await requireCase(key, exec)
        const reportJson = buildReportJson(scoutCase, { language })
        return {
          caseId: scoutCase.caseId,
          decision: scoutCase.decision,
          report: renderReportOf(scoutCase),
          completeness: summarizeCompleteness(reportJson.completeness),
          audit: reportJson.audit,
          // The declared schema is an open object; round-tripping gives the
          // registry a lossless JSON value without re-declaring the whole dossier.
          reportJson: JSON.parse(JSON.stringify(reportJson)),
          coverage: computeCoverage(scoutCase),
        }
      },
    }))

    yield ctx.tools.register(defineTool({
      name: 'scout_audit',
      description: 'Audit a dsh-scout case: return a 0-100 completeness score, an A-D grade, every evidence problem grouped by severity, and an ordered fix list. Use this before concluding, exporting, or telling the user the report is complete.',
      parameters: {
        caseId: { type: 'string', required: true, description: 'Existing case identifier.' },
      },
      output: {
        schema: {
          type: 'object' as const,
          additionalProperties: false,
          properties: {
            caseId: { type: 'string' as const, required: true as const },
            ...auditSchema().properties,
            completeness: completenessSchema(),
          },
        },
        render: (_args: unknown, value: { score: number; grade: string; counts: { blocking: number; material: number; info: number }; issues: Array<{ severity: string; message: string; fix: string }> }) => {
          const audit = strings.report.audit
          const lines = [formatScoutString(audit.scoreLine, {
            score: value.score,
            grade: value.grade,
            blocking: value.counts.blocking,
            material: value.counts.material,
            info: value.counts.info,
          })]
          if (!value.issues.length) {
            lines.push(audit.clean)
          } else {
            for (const issue of value.issues.slice(0, 10)) {
              lines.push(formatScoutString(audit.issueLine, { severity: audit.severity[issue.severity as 'blocking' | 'material' | 'info'], message: issue.message }))
              lines.push(formatScoutString(audit.fixLine, { fix: issue.fix }))
            }
            if (value.issues.length > 10) lines.push(`- +${value.issues.length - 10} more`)
          }
          return [{ type: 'text' as const, text: lines.join('\n') }]
        },
      },
      async execute(args, exec) {
        const key = caseKey(args.caseId, exec.agent?.id)
        const scoutCase = await requireCase(key, exec)
        // The audit is a live check: unlike report/export, it measures source
        // freshness against today so genuinely old evidence is reported.
        const reportJson = buildReportJson(scoutCase, { language, asOf: new Date().toISOString() })
        return {
          caseId: scoutCase.caseId,
          ...reportJson.audit,
          completeness: summarizeCompleteness(reportJson.completeness),
        }
      },
    }))

    yield ctx.tools.register(defineTool({
      name: 'scout_export',
      description: 'Persist a dsh-scout case as the durable six-file export (case.json, sources.json, claims.json, events.jsonl, report.md, report.json) plus a completion marker whose final form carries a SHA-256 manifest of those six files. targetDir is optional and defaults to the configured scoutDir (or ./dsh-scout) plus the case id. The returned targetDir is the resolved absolute directory.',
      parameters: {
        caseId: { type: 'string', required: true, description: 'Existing case identifier.' },
        targetDir: { type: 'string', description: 'Directory path to write the six export files into; defaults to <scoutDir>/<caseId>.' },
      },
      output: {
        schema: {
          type: 'object' as const,
          additionalProperties: false,
          properties: {
            caseId: { type: 'string' as const, required: true as const },
            targetDir: { type: 'string' as const, required: true as const },
            files: { type: 'array' as const, items: { type: 'string' as const }, required: true as const },
            persisted: { type: 'boolean' as const, required: true as const },
            complete: { type: 'boolean' as const, required: true as const },
            manifest: {
              type: 'array' as const,
              items: {
                type: 'object' as const,
                additionalProperties: false,
                properties: {
                  name: { type: 'string' as const, required: true as const },
                  bytes: { type: 'integer' as const, required: true as const },
                  sha256: { type: 'string' as const, required: true as const },
                },
              },
              required: true as const,
            },
            totalBytes: { type: 'integer' as const, required: true as const },
            error: { type: 'string' as const },
          },
        },
        render: (_args: unknown, value: { targetDir: string; persisted: boolean; complete: boolean; error?: string }) => [
          {
            type: 'text' as const,
            text: value.persisted
              ? `exported to ${value.targetDir} (complete: ${value.complete})`
              : `EXPORT FAILED (${value.targetDir}): ${value.error ?? 'unknown error'}`,
          },
        ],
      },
      async execute(args, exec) {
        const fs = fsService()
        if (!fs) throw new Error('Filesystem service is unavailable in this host')
        const key = caseKey(args.caseId, exec.agent?.id)
        const scoutCase = await requireCase(key, exec)
        const targetDir = args.targetDir || caseExportDir(scoutCase.caseId)
        const exported = await exportCase(scoutCase, targetDir, fs, execCwd(exec), exec.signal, false, writePolicyFor(exec))
        cases.set(key, exported.scoutCase)
        return {
          caseId: scoutCase.caseId,
          targetDir: exported.persist.targetDir,
          files: [...EXPORT_FILE_NAMES, EXPORT_MARKER_FILE],
          persisted: exported.persist.persisted,
          complete: exported.persist.persisted,
          manifest: exported.persist.manifest ?? [],
          totalBytes: exported.persist.totalBytes ?? 0,
          ...(exported.persist.error ? { error: exported.persist.error } : {}),
        }
      },
    }))

    yield ctx.tools.register(defineTool({
      name: 'scout_questions',
      description: 'Derive a deduplicated, prioritized interview question list from the case: unverified blocking/material next actions first, then questions for missing required role dimensions, then the default interview questions.',
      parameters: {
        caseId: { type: 'string', required: true, description: 'Existing case identifier.' },
      },
      output: {
        schema: {
          type: 'object' as const,
          additionalProperties: false,
          properties: {
            caseId: { type: 'string' as const, required: true as const },
            questions: { type: 'array' as const, items: { type: 'string' as const }, required: true as const },
          },
        },
        render: (_args: unknown, value: { questions: string[] }) => [
          {
            type: 'text' as const,
            text: value.questions.length
              ? value.questions.map((question, index) => `${index + 1}. ${question}`).join('\n')
              : 'No interview questions derived yet.',
          },
        ],
      },
      async execute(args, exec) {
        const key = caseKey(args.caseId, exec.agent?.id)
        const scoutCase = await requireCase(key, exec)
        return { caseId: scoutCase.caseId, questions: generateInterviewQuestions(scoutCase, { language }) }
      },
    }))

    yield ctx.tools.register(defineTool({
      name: 'scout_import',
      description: 'Restore a dsh-scout case from an export directory, then recompute its decision. Exports written before 0.9.1 have no completion marker: they still import, but `complete` reports false.',
      parameters: {
        caseId: { type: 'string', required: true, description: 'Case identifier to restore; must match the exported case.json.' },
        sourceDir: { type: 'string', required: true, description: 'Directory path containing the export files.' },
      },
      output: mutationOutput(),
      async execute(args, exec) {
        const fs = fsService()
        if (!fs) throw new Error('Filesystem service is unavailable in this host')
        const key = caseKey(args.caseId, exec.agent?.id)
        const cwd = execCwd(exec)
        const restored = importCaseFromFiles(await readExportFiles(args.sourceDir, fs, cwd, exec.signal))
        if (restored.caseId !== args.caseId) {
          throw new Error(`Case id mismatch: export has ${restored.caseId}, requested ${args.caseId}`)
        }
        const nextCase = decide(recordEvent(restored, 'case_imported', { sourceDir: args.sourceDir }))
        cases.set(key, nextCase)
        return {
          ...buildEnvelope(nextCase, { kind: 'case_imported', ids: [nextCase.caseId] }),
          sourceDir: args.sourceDir,
          complete: await readCompletionMarker(args.sourceDir, fs, cwd, exec.signal),
        }
      },
    }))

    yield ctx.tools.register(defineTool({
      name: 'scout_add_source',
      description: 'Register a source before attaching it to claims.',
      parameters: {
        caseId: { type: 'string', required: true, description: 'Existing case identifier.' },
        sourceId: { type: 'string', required: true, description: 'Stable source identifier.' },
        sourceType: { type: 'string', enum: SOURCE_TYPES, required: true, description: 'Closed source category used by evidence policy.' },
        title: { type: 'string', required: true, description: 'Human-readable source title.' },
        url: { type: 'string', required: true, description: 'Source URL, or an empty string for local/user-provided material.' },
        evidenceLevel: { type: 'string', enum: EVIDENCE_LEVELS, required: true, description: 'Source quality from E0 to E3.' },
      },
      output: mutationOutput(),
      async execute(args, exec) {
        const key = caseKey(args.caseId, exec.agent?.id)
        const scoutCase = await requireCase(key, exec)
        const duplicate = args.url ? findSourceByUrl(scoutCase, args.url) : undefined
        if (duplicate && duplicate.sourceId !== args.sourceId) {
          throw new Error(
            `URL already registered as ${duplicate.sourceId}. Use scout_ingest to upgrade its metadata, `
            + 'or attach claims to the existing source id instead of creating a duplicate',
          )
        }
        const source: ScoutSource = {
          sourceId: args.sourceId,
          type: args.sourceType,
          title: args.title,
          url: args.url || null,
          capturedAt: new Date().toISOString(),
          evidenceLevel: args.evidenceLevel,
          status: 'captured',
        }
        let nextCase = recordEvent(addSource(scoutCase, source, authoritySuffixes), 'source_added', {
          sourceId: source.sourceId,
          evidenceLevel: source.evidenceLevel,
        })
        const persisted = await maybePersist(nextCase, exec)
        nextCase = persisted.scoutCase
        cases.set(key, nextCase)
        return buildEnvelope(nextCase, {
          kind: 'source_added',
          ids: [args.sourceId],
          labels: [args.title],
        }, { persist: persisted.persist })
      },
    }))

    yield ctx.tools.register(defineTool({
      name: 'scout_verify_identity',
      description: 'Confirm the legal company identity from registered sources. With E3 registry evidence for the registration number the tier is `verified`; with two independent sources covering every field it is `corroborated` (decision-useful, never presented as official verification). Use fieldSources to record which source supports which field.',
      parameters: {
        caseId: { type: 'string', required: true, description: 'Existing case identifier.' },
        legalEntity: { type: 'string', required: true, description: 'Verified legal entity name.' },
        registrationNumber: { type: 'string', required: true, description: 'Registry or unified social credit identifier.' },
        registeredRegion: { type: 'string', required: true, description: 'Verified registration region.' },
        legalRepresentative: { type: 'string', required: true, description: 'Verified legal representative.' },
        brandRelationship: { type: 'string', required: true, description: 'How the investigated brand relates to the legal entity.' },
        sourceIds: { type: 'string', required: true, description: 'Comma-separated identity sources (E3 authoritative source for `verified`, two independent sources for `corroborated`).' },
        fieldSources: { type: 'string', description: 'Optional JSON per-field provenance, e.g. {"legalEntity":"src-1,src-3","registrationNumber":"src-1","registeredRegion":"src-3","legalRepresentative":"src-1","brandRelationship":"src-2"}. When present every field must be covered.' },
      },
      output: mutationOutput(),
      async execute(args, exec) {
        const key = caseKey(args.caseId, exec.agent?.id)
        const scoutCase = await requireCase(key, exec)
        const fieldSources = parseIdentityFieldSources(args.fieldSources)
        const verifiedCase = verifyIdentity(scoutCase, {
          legalEntity: args.legalEntity,
          registrationNumber: args.registrationNumber,
          registeredRegion: args.registeredRegion,
          legalRepresentative: args.legalRepresentative,
          brandRelationship: args.brandRelationship,
          sourceIds: args.sourceIds.split(',').map(value => value.trim()).filter(Boolean),
          ...(fieldSources ? { fieldSources } : {}),
        }, authoritySuffixes)
        let nextCase = recordEvent(decide(verifiedCase), 'identity_verified', {
          legalEntity: args.legalEntity,
          registrationNumber: args.registrationNumber,
          identityStatus: verifiedCase.subject.identityStatus,
          ...(fieldSources ? { fieldSources } : {}),
        })
        const persisted = await maybePersist(nextCase, exec)
        nextCase = persisted.scoutCase
        cases.set(key, nextCase)
        return buildEnvelope(nextCase, { kind: 'identity_verified', ids: [args.legalEntity] }, { persist: persisted.persist })
      },
    }))

    yield ctx.tools.register(defineTool({
      name: 'scout_verify_claim',
      description: 'Promote an existing claim to verified while preserving its prior evidence state.',
      parameters: {
        caseId: { type: 'string', required: true, description: 'Existing case identifier.' },
        claimId: { type: 'string', required: true, description: 'Existing claim identifier.' },
        evidenceLevel: { type: 'string', enum: EVIDENCE_LEVELS, required: true, description: 'Updated source quality from E0 to E3.' },
        sourceIds: { type: 'string', required: true, description: 'Comma-separated registered source identifiers.' },
        confidenceNote: { type: 'string', required: true, description: 'Why the new sources justify verified status.' },
        nextAction: { type: 'string', required: true, description: 'Smallest next action after verification.' },
      },
      output: mutationOutput(),
      async execute(args, exec) {
        const key = caseKey(args.caseId, exec.agent?.id)
        const scoutCase = await requireCase(key, exec)
        let nextCase = recordEvent(decide(verifyClaim(scoutCase, {
          claimId: args.claimId,
          evidenceLevel: args.evidenceLevel,
          sourceIds: args.sourceIds.split(',').map(value => value.trim()).filter(Boolean),
          confidenceNote: args.confidenceNote,
          nextAction: args.nextAction,
        })), 'claim_verified', {
          claimId: args.claimId,
          evidenceLevel: args.evidenceLevel,
        })
        const persisted = await maybePersist(nextCase, exec)
        nextCase = persisted.scoutCase
        cases.set(key, nextCase)
        return buildEnvelope(nextCase, { kind: 'claim_verified', ids: [args.claimId] }, { persist: persisted.persist })
      },
    }))
  }, 'dsh-scout tools')

  /* -------------------------------------------------------------- *
   * Host entry points: a `/scout` command and a registered Skill.
   * Both are optional services bound through `ctx.inject`, so a host
   * without them simply skips the registration.
   * -------------------------------------------------------------- */

  const runScoutCommand = async (invocation: ScoutCommandInvocation): Promise<ScoutCommandResult> => {
    const raw = typeof invocation?.rawInput === 'string' ? invocation.rawInput.trim() : ''
    const [action = 'help', caseId = '', commandTargetDir = ''] = raw.split(/\s+/).filter(Boolean)
    if (action === 'help' || !caseId) {
      return {
        kind: 'success',
        text: 'usage: /scout status <caseId> | /scout questions <caseId> | /scout report <caseId> | /scout export <caseId> [targetDir]',
      }
    }
    const key = caseKey(caseId, invocation?.agent?.id)
    let scoutCase: ScoutCase
    try {
      // Same state machine as the tools: a cold process rehydrates from disk
      // instead of answering "Unknown case" for a case that plainly exists.
      scoutCase = await requireCase(key, invocation)
    } catch (error) {
      return { kind: 'error', text: messageOf(error) }
    }
    if (action === 'status') {
      const verified = scoutCase.claims.filter(claim => claim.status === 'verified').length
      return {
        kind: 'success',
        text: `[${scoutCase.caseId}] ${scoutCase.decision} · identity ${scoutCase.subject.identityStatus}`
          + ` · sources ${scoutCase.sources.length} / claims ${scoutCase.claims.length}`
          + ` (verified ${verified}, open ${scoutCase.claims.length - verified})`
          // Trailing, so the case facts stay the leading, greppable part of the
          // line. This is the one surface that can state the version: reaching
          // this branch already proves the plugin loaded.
          + ` · dsh-scout ${PLUGIN_VERSION}`,
      }
    }
    if (action === 'questions') {
      return { kind: 'success', text: generateInterviewQuestions(scoutCase, { language }).map((q, i) => `${i + 1}. ${q}`).join('\n') }
    }
    if (action === 'report') {
      return { kind: 'success', text: renderReportOf(scoutCase) }
    }
    if (action === 'export') {
      const fs = fsService()
      if (!fs) return { kind: 'error', text: 'Filesystem service is unavailable in this host' }
      const targetDir = commandTargetDir || caseExportDir(scoutCase.caseId)
      const exported = await exportCase(
        scoutCase,
        targetDir,
        fs,
        invocation?.agent?.session?.header?.cwd,
        invocation?.signal,
        false,
        writePolicyFor(invocation),
      )
      cases.set(key, exported.scoutCase)
      return exported.persist.persisted
        ? { kind: 'success', text: `exported to ${exported.persist.targetDir}` }
        : { kind: 'error', text: `export failed (${exported.persist.targetDir}): ${exported.persist.error ?? 'unknown error'}` }
    }
    return { kind: 'error', text: `Unknown /scout action: ${action}` }
  }

  const SCOUT_SKILL_CONTENT = [
    '# dsh-scout (司察) due-diligence workflow',
    '',
    'Use the scout tools when the user wants to judge whether a company and a role are worth',
    'pursuing, and what must be verified before deciding.',
    '',
    '## Order',
    '1. `scout_start` — create the case. The decision starts at VERIFY.',
    '2. `scout_search` / `scout_ingest` / `scout_add_source` — collect and register sources.',
    '3. `scout_add_claim` — attach evidence-bounded claims (batch drafts come from `scout_ingest`).',
   '4. `scout_verify_identity` — confirm the legal entity from an E3 registry/regulator source.',
   '5. `scout_verify_claim` — promote a claim once stronger sources exist.',
    '6. `scout_audit` — quantify completeness (0-100, A-D) and list every blocking gap before concluding.',
    '7. `scout_report` / `scout_questions` — the full dossier and the interview question list.',
    '8. `scout_export` — persist the six-file export plus marker; `scout_import` restores it later.',
    '',
    '## Evidence discipline (enforced by the tools, do not try to bypass)',
    '1. A claim may never cite a higher evidence level than its strongest source.',
    '2. A high-impact claim with no source must stay `unknown` or `needs_verification`.',
    '3. `scout_verify_identity` requires a linked E3 registry/regulator/official-filing source over HTTPS.',
    '4. The decision stays VERIFY while the identity is unverified or a blocking/material claim is open.',
    '',
    '## Reading tool output',
   'Mutation tools return a compact status summary (decision, counts, what changed, next actions).',
    'Every mutation also reports a completeness score and the first gap, so an incomplete case is visible immediately.',
    'Call `scout_report` when the full dossier is actually needed; call `scout_audit` when you need the gap list only.',
  ].join('\n')

  const bindOptional = (serviceName: string, install: (service: unknown) => () => void) => {
    ctx.inject([serviceName], (child: Context) => {
      const service = (child as unknown as Record<string, unknown>)[serviceName]
      if (!service) return
      child.effect(() => install(service), `dsh-scout ${serviceName}`)
    })
  }

  bindOptional('commands', service => (service as ScoutCommands).register({
    name: 'scout',
    description: 'Inspect a dsh-scout case: /scout status|questions|report|export <caseId>',
    handler: runScoutCommand,
  }))

  bindOptional('skills', service => (service as ScoutSkills).register({
    name: 'scout',
    description: 'Evidence-driven company and job due diligence with the dsh-scout tools.',
    whenToUse: 'When the user asks whether a company/role is worth pursuing, or wants a background check with sources and interview questions.',
    content: SCOUT_SKILL_CONTENT,
    // `SkillRegistration` keeps `source` required (only invocation/provider are
    // optional); the registry defaults provider but never source, so omitting it
    // yields a summary whose declared non-optional `source` reads back undefined.
    source: 'runtime',
    invocation: { modelInvocable: true, userInvocable: true },
  }))
}

export * from './model.js'

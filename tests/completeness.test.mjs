import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addClaim,
  addSource,
  appendEvent,
  auditCase,
  buildReportJson,
  computeCompleteness,
  createCase,
  decideCase,
  exportCaseFiles,
  importCaseFromFiles,
  renderReport,
  verifyIdentity,
} from '../dist/model.js'

const source = (sourceId, type, url, evidenceLevel, capturedAt = '2026-12-01') => ({
  sourceId, type, url, evidenceLevel, capturedAt, title: sourceId, status: 'captured',
})

const claim = (claimId, dimension, impact, status, evidenceLevel, sourceIds, extra = {}) => ({
  claimId,
  text: `Finding for ${dimension}`,
  dimension,
  impact,
  status,
  evidenceLevel,
  sourceIds,
  confidenceNote: 'Two independent public sources agree.',
  nextAction: 'Re-check before the next round.',
  ...extra,
})

function bareCase() {
  return decideCase(createCase({ caseId: 'bare', companyName: 'Bare Co', roleTitle: 'HR Head' }))
}

function richCase() {
  let scoutCase = createCase({ caseId: 'rich', companyName: 'Rich Co', roleTitle: 'HR Head', location: 'Shenzhen' })
  scoutCase = addSource(scoutCase, source('src-registry', 'company_registry', 'https://www.gsxt.gov.cn/corp/1', 'E3'))
  scoutCase = addSource(scoutCase, source('src-media', 'independent_media', 'https://example.com/media', 'E2'))
  scoutCase = addSource(scoutCase, source('src-job', 'job_posting', 'https://www.zhipin.com/job/1', 'E2'))
  scoutCase = verifyIdentity(scoutCase, {
    legalEntity: 'Rich Co Ltd',
    registrationNumber: '91440300RICH',
    registeredRegion: 'Shenzhen',
    legalRepresentative: 'Li Si',
    brandRelationship: 'Operating entity',
    sourceIds: ['src-registry'],
  })
  const claims = [
    claim('c-role', 'role_existence', 'blocking', 'verified', 'E2', ['src-media']),
    claim('c-report', 'reporting_line', 'material', 'verified', 'E2', ['src-job']),
    claim('c-mandate', 'mandate', 'blocking', 'verified', 'E2', ['src-media', 'src-job']),
    claim('c-risk', 'risk', 'material', 'verified', 'E2', ['src-media'], { interviewQuestion: 'How is this risk handled?' }),
    claim('c-product', 'product_and_technology', 'material', 'verified', 'E2', ['src-media']),
    claim('c-fit', 'role_fit', 'informational', 'verified', 'E2', ['src-job'], { interviewQuestion: 'What does success look like?' }),
  ]
  for (const item of claims) scoutCase = addClaim(scoutCase, item)
  scoutCase = appendEvent(scoutCase, { eventId: 'evt-1', type: 'case_started', at: '2026-12-01T00:00:00.000Z', detail: {} })
  return decideCase(scoutCase)
}

test('a bare case scores low, names every blocking gap, and still renders a complete skeleton', () => {
  const scoutCase = bareCase()
  const report = computeCompleteness(scoutCase)
  assert.ok(report.score <= 20, `bare case scored ${report.score}`)
  assert.equal(report.grade, 'D')
  assert.deepEqual(report.gaps.map(gap => gap.code), [
    'no_sources', 'no_claims', 'identity_unverified',
    'required_dimension_open', 'required_dimension_open', 'required_dimension_open',
    'risk_untouched', 'questions_missing',
  ])
  const audit = auditCase(scoutCase)
  assert.ok(audit.counts.blocking >= 2)
  assert.ok(audit.fixes.length > 0)
  assert.match(renderReport(scoutCase), /## 报告完整度/)
  assert.match(renderReport(scoutCase), /## 证据审计/)
})

test('a decision-grade case scores A, has no gaps, and no blocking audit issue', () => {
  const scoutCase = richCase()
  assert.equal(scoutCase.subject.identityStatus, 'verified')
  const report = computeCompleteness(scoutCase)
  assert.ok(report.score >= 85, `rich case scored ${report.score}`)
  assert.equal(report.grade, 'A')
  assert.deepEqual(report.gaps, [])
  assert.equal(report.metrics.sourcesByLevel.E3, 1)
  assert.equal(report.metrics.distinctSourceHosts, 3)
  assert.equal(report.metrics.requiredDimensionsVerified, 3)
  const audit = auditCase(scoutCase)
  assert.equal(audit.counts.blocking, 0)
  assert.equal(audit.counts.material, 0)
})

test('audit asOf flags stale sources while the deterministic report stays stable', () => {
  const scoutCase = richCase()
  const oldSources = {
    ...scoutCase,
    sources: scoutCase.sources.map(source => ({ ...source, capturedAt: '2020-01-01T00:00:00.000Z' })),
  }
  const live = auditCase(oldSources, { asOf: '2026-12-14T00:00:00.000Z' })
  assert.ok(live.issues.some(issue => issue.code === 'stale_source'), 'live audit must flag stale evidence')
  assert.equal(computeCompleteness(oldSources).metrics.staleSources, 0, 'the deterministic default uses the newest source date')
  assert.ok(
    computeCompleteness(oldSources, { asOf: '2026-12-14T00:00:00.000Z' }).score
      < computeCompleteness(oldSources).score,
    'stale evidence must lower the live score',
  )
})

test('adding a contradiction lowers the score and produces a blocking audit issue', () => {
  let scoutCase = richCase()
  const before = computeCompleteness(scoutCase).score
  scoutCase = addClaim(scoutCase, claim('c-conflict', 'market_and_competition', 'blocking', 'contradicted', 'E2', ['src-media']))
  scoutCase = decideCase(scoutCase)
  const after = computeCompleteness(scoutCase)
  assert.ok(after.score < before, `score must drop: ${before} -> ${after.score}`)
  assert.ok(after.gaps.some(gap => gap.code === 'contradictions'))
  const audit = auditCase(scoutCase)
  assert.equal(audit.counts.blocking, 1)
  assert.equal(audit.issues.find(issue => issue.code === 'contradiction').severity, 'blocking')
})

test('report.json is deterministic and carries every source, claim and timeline entry', () => {
  const scoutCase = richCase()
  const first = buildReportJson(scoutCase)
  const second = buildReportJson(scoutCase)
  assert.deepEqual(first, second)
  assert.equal(first.schemaVersion, 'dsh-scout.report.v1')
  assert.equal(first.case.caseId, 'rich')
  assert.equal(first.evidence.sources.length, scoutCase.sources.length)
  assert.equal(first.claims.length, scoutCase.claims.length)
  assert.equal(first.coverage.length, 11)
  assert.equal(first.completeness.score, computeCompleteness(scoutCase).score)
  assert.equal(first.audit.score, first.completeness.score)
  assert.ok(first.interviewQuestions.length > 0)
  assert.ok(Array.isArray(first.timeline))
  assert.equal(first.timeline[0].type, 'case_started')
})

test('report.md exposes the dossier sections in order and no internal codes in the body', () => {
  const report = renderReport(richCase())
  const headings = [
    '## 30 秒结论',
    '## 报告完整度',
    '## 1. 公司与主体（已确认）',
    '## 2. 已确认的事实（阶段：可直接使用）',
    '## 3. 线索与待确认（阶段：先别当事实）',
    '## 4. 风险与红旗（阶段：已识别）',
    '## 5. 面试问题（按主题，最多 12 条）',
    '## 6. 距离下一步还差什么',
    '## 7. 决策依据（为什么是这个判断）',
    '## 8. 证据质量（这份报告靠什么支撑）',
    '## 9. 未知项（明确写出来）',
    '## 10. 下一步行动（按优先级）',
    '## 证据审计',
    '## 附录 A · 来源表',
    '## 附录 B · 主张台账（技术可追溯）',
    '## 附录 C · 调查覆盖度',
    '## 附录 D · 术语表',
    '## 附录 E · 事件时间线',
  ]
  const positions = headings.map(heading => report.indexOf(heading))
  assert.ok(positions.every(position => position >= 0), 'every dossier section must exist')
  assert.deepEqual([...positions].sort((left, right) => left - right), positions, 'sections must render in order')
  const body = report.slice(0, report.indexOf('## 附录 A · 来源表'))
  assert.doesNotMatch(body, /\bE[0-3]\b/)
  assert.doesNotMatch(body, /src-\d+/)
  assert.doesNotMatch(body, /\b(verified|reported|inferred|contradicted|needs_verification|blocking|material|informational)\b/i)
})

test('the export carries report.json and an older five-file import still restores the case', () => {
  const scoutCase = richCase()
  const files = exportCaseFiles(scoutCase)
  assert.deepEqual(Object.keys(files).sort(), [
    'case.json', 'claims.json', 'events.jsonl', 'report.json', 'report.md', 'sources.json',
  ])
  const reportJson = JSON.parse(files['report.json'])
  assert.equal(reportJson.schemaVersion, 'dsh-scout.report.v1')
  assert.equal(reportJson.case.caseId, 'rich')
  const legacy = { ...files }
  delete legacy['report.md']
  delete legacy['report.json']
  assert.equal(importCaseFromFiles(legacy).caseId, 'rich')
})

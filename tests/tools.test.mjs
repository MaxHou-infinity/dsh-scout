import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { validateJsonSchemaValue } from '@deepseek-ai/dsh-tools'
import { apply, Config, inject, name } from '../dist/index.js'
import {
  createCase,
  exportCaseFiles,
  importCaseFromFiles,
  inferEvidenceLevel,
  inferSourceType,
  isTrustedAuthorityUrl,
} from '../dist/model.js'

/* ------------------------------------------------------------------ *
 * Harness
 * ------------------------------------------------------------------ */

const ALL_TOOLS = [
  'scout_add_claim',
  'scout_add_source',
  'scout_audit',
  'scout_compare',
  'scout_export',
  'scout_import',
  'scout_ingest',
  'scout_questions',
  'scout_report',
  'scout_search',
  'scout_start',
  'scout_verify_claim',
  'scout_verify_identity',
]

const execFor = (sessionId = 'session-a') => ({ agent: { id: sessionId } })

/** In-memory fs double keyed by display path. */
function mockFs(store = new Map(), options = {}) {
  return {
    store,
    async resolve(path) {
      return { targetKey: path, displayPath: path }
    },
    async readText(target) {
      if (!store.has(target.displayPath)) throw new Error(`not found: ${target.displayPath}`)
      return store.get(target.displayPath)
    },
    async writeText(target, content) {
      if (options.failWrites) throw new Error(options.failWrites)
      store.set(target.displayPath, content)
      return { operation: 'create' }
    },
  }
}

/**
 * Mount the plugin with the minimal Context surface it touches. `ctx.get`
 * reads the live object, so a service can be attached after `apply()` to
 * exercise call-time service resolution.
 */
function mountPlugin({ config, services = {} } = {}) {
  const registered = []
  const disposed = []
  const effects = []
  const injections = []
  // A real ctx.effect accepts either a generator of disposers (as the tool
  // registration uses) or a callback returning one disposer.
  const collectEffects = (execute) => {
    const result = execute()
    if (result && typeof result[Symbol.iterator] === 'function') effects.push(...result)
    else if (typeof result === 'function') effects.push(result)
  }
  const ctx = {
    get(serviceName) {
      return this[serviceName]
    },
    tools: {
      register(tool) {
        registered.push(tool)
        return () => disposed.push(tool.name)
      },
    },
    effect: collectEffects,
    inject(dependencies, callback) {
      injections.push([...dependencies, callback])
      // Mirror the real binding: the callback runs against a child context that
      // sees the injected services and owns its own effect scope. Without this
      // the optional-seam registrations (command, Skill) would never run here.
      const child = {
        get(serviceName) {
          return this[serviceName]
        },
        effect: collectEffects,
      }
      for (const dependency of dependencies) {
        if (dependency in ctx) child[dependency] = ctx[dependency]
      }
      callback(child)
    },
  }
  Object.assign(ctx, services)
  apply(ctx, config)
  return {
    ctx,
    registered,
    disposed,
    effects,
    injections,
    tools: new Map(registered.map(tool => [tool.name, tool])),
  }
}

/** Assert a canonical value satisfies the tool's own declared output schema. */
function assertSchemaConforms(mounted, toolName, value) {
  const tool = mounted.tools.get(toolName)
  const violations = validateJsonSchemaValue(tool.output.schema, value)
  assert.deepEqual(violations, [], `${toolName} value violates its declared schema`)
}

const renderedText = (blocks) => blocks.filter(block => block.type === 'text').map(block => block.text).join('')
const outputBytes = (blocks) => Buffer.byteLength(renderedText(blocks), 'utf8')
const renderOutput = (mounted, toolName, value) => mounted.tools.get(toolName).output.render({}, value)

/* ------------------------------------------------------------------ *
 * Tool surface
 * ------------------------------------------------------------------ */

test('exports a disposable DSH plugin tool surface', async () => {
  const mounted = mountPlugin()
  assert.equal(name, 'dsh-scout')
  assert.deepEqual(inject, ['tools'])
  assert.deepEqual(mounted.registered.map(tool => tool.name).sort(), ALL_TOOLS)
  for (const dispose of mounted.effects.reverse()) dispose()
  assert.deepEqual(mounted.disposed.sort(), [...ALL_TOOLS].sort())
})

test('isolates identical case ids by DSH agent session identity', async () => {
  const mounted = mountPlugin()
  const start = mounted.tools.get('scout_start')
  const report = mounted.tools.get('scout_report')

  await start.execute({ caseId: 'same-id', companyName: 'Company A', roleTitle: 'Role A', location: '' }, execFor('session-a'))
  await start.execute({ caseId: 'same-id', companyName: 'Company B', roleTitle: 'Role B', location: '' }, execFor('session-b'))

  const reportA = (await report.execute({ caseId: 'same-id' }, execFor('session-a'))).report
  const reportB = (await report.execute({ caseId: 'same-id' }, execFor('session-b'))).report
  assert.match(reportA, /^# Company A$/m)
  assert.match(reportA, /^> 岗位：Role A/m)
  assert.doesNotMatch(reportA, /Company B/)
  assert.match(reportB, /^# Company B$/m)
})

/* ------------------------------------------------------------------ *
 * Output contract
 * ------------------------------------------------------------------ */

test('mutation tools return a schema-valid compact envelope instead of the whole case', async () => {
  const mounted = mountPlugin()
  const value = await mounted.tools.get('scout_start').execute({
    caseId: 'compact',
    companyName: 'Example Co',
    roleTitle: 'HR Head',
    location: 'Shenzhen',
  }, execFor())

  assertSchemaConforms(mounted, 'scout_start', value)
  assert.deepEqual(Object.keys(value).sort(), [
    'caseId', 'changed', 'completeness', 'counts', 'decision', 'identity', 'nextActions', 'ok',
  ])
  assert.equal(value.changed.kind, 'case_started')
  assert.equal(value.decision, 'VERIFY')
  assert.deepEqual(value.counts, { sources: 0, claims: 0, verified: 0, open: 0 })
  assert.ok(value.completeness.score <= 20)
  assert.equal(value.completeness.grade, 'D')

  const content = renderOutput(mounted, 'scout_start', value)
  assert.ok(outputBytes(content) < 1024, `render was ${outputBytes(content)} bytes`)
  assert.doesNotMatch(renderedText(content), /"schemaVersion"/, 'must not dump the raw case JSON')
})

test('every mutating tool renders under the 1 KB model-facing budget on a loaded case', async () => {
  const mounted = mountPlugin()
  await mounted.tools.get('scout_start').execute({
    caseId: 'budget', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())

  const items = []
  for (let index = 1; index <= 12; index += 1) {
    items.push({
      url: `https://example.com/report-${index}`,
      title: `Independent report ${index}`,
      claim: { text: `Finding number ${index} about the company and the role.`, dimension: 'risk', impact: 'material' },
    })
  }
  const value = await mounted.tools.get('scout_ingest').execute({
    caseId: 'budget', itemsJson: JSON.stringify(items),
  }, execFor())

  assertSchemaConforms(mounted, 'scout_ingest', value)
  assert.equal(value.counts.sources, 12)
  assert.equal(value.counts.claims, 12)
  assert.ok(value.changed.ids.length > 0)
  assert.ok(value.nextActions.length <= 3)

  const content = renderOutput(mounted, 'scout_ingest', value)
  assert.ok(outputBytes(content) < 1024, `render was ${outputBytes(content)} bytes`)
})

test('scout_report stays the only tool that returns the full artifact', async () => {
  const mounted = mountPlugin()
  await mounted.tools.get('scout_start').execute({
    caseId: 'full', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())

  const value = await mounted.tools.get('scout_report').execute({ caseId: 'full' }, execFor())
  assertSchemaConforms(mounted, 'scout_report', value)
  assert.equal(value.caseId, 'full')
  assert.equal(value.decision, 'VERIFY')
  assert.match(value.report, /^# Example Co$/m)
  assert.match(value.report, /## 6\. 距离下一步还差什么/)
  assert.equal(value.completeness.grade, 'D')
  assert.match(value.report, /## 报告完整度/)
  assert.match(value.report, /## 7\. 决策依据/)
  assert.match(value.report, /## 10\. 下一步行动/)
  assert.match(value.report, /## 附录 E · 事件时间线/)
  assert.equal(value.reportJson.schemaVersion, 'dsh-scout.report.v1')
  assert.equal(value.reportJson.completeness.score, value.completeness.score)
  assert.ok(Array.isArray(value.audit.issues))
})

/* ------------------------------------------------------------------ *
 * Durable export
 * ------------------------------------------------------------------ */

test('exports and imports a case through the fs-backed tools, reporting the resolved path', async () => {
  const fs = mockFs()
  const mounted = mountPlugin({ services: { fs } })

  await mounted.tools.get('scout_start').execute({
    caseId: 'persisted', companyName: 'Example Co', roleTitle: 'HR Head', location: 'Shenzhen',
  }, execFor())
  await mounted.tools.get('scout_add_source').execute({
    caseId: 'persisted', sourceId: 'job-posting', sourceType: 'job_posting',
    title: 'Example job posting', url: 'https://example.com/job', evidenceLevel: 'E1',
  }, execFor())
  await mounted.tools.get('scout_add_claim').execute({
    caseId: 'persisted', claimId: 'claim-1', text: 'The role exists.', status: 'reported',
    evidenceLevel: 'E1', dimension: 'role_existence', impact: 'blocking', sourceIds: 'job-posting',
    confidenceNote: 'The job posting is a company-controlled source.',
    nextAction: 'Confirm the mandate in the interview.',
  }, execFor())

  const exported = await mounted.tools.get('scout_export').execute({
    caseId: 'persisted', targetDir: '/tmp/scout-cases/persisted',
  }, execFor())
  assertSchemaConforms(mounted, 'scout_export', exported)
  assert.equal(exported.persisted, true)
  assert.equal(exported.complete, true)
  assert.equal(exported.targetDir, '/tmp/scout-cases/persisted')
  assert.deepEqual(exported.files, [
    'case.json', 'sources.json', 'claims.json', 'events.jsonl', 'report.md', 'report.json', 'export.complete.json',
  ])
  for (const fileName of exported.files) {
    assert.ok(fs.store.has(`/tmp/scout-cases/persisted/${fileName}`), `missing ${fileName}`)
  }
  assert.equal(exported.manifest.length, 7)
  assert.equal(exported.totalBytes, exported.manifest.reduce((total, entry) => total + entry.bytes, 0))
  assert.ok(exported.manifest.every(entry => /^[a-f0-9]{64}$/.test(entry.sha256)))
  const marker = JSON.parse(fs.store.get('/tmp/scout-cases/persisted/export.complete.json'))
  assert.equal(marker.integrity.algorithm, 'sha256')
  assert.equal(marker.integrity.files.length, 6)
  const returnedByName = new Map(exported.manifest.map(entry => [entry.name, entry]))
  for (const entry of marker.integrity.files) {
    const content = fs.store.get(`/tmp/scout-cases/persisted/${entry.name}`)
    assert.equal(entry.bytes, Buffer.byteLength(content, 'utf8'))
    assert.equal(entry.sha256, createHash('sha256').update(content, 'utf8').digest('hex'))
    assert.deepEqual(entry, returnedByName.get(entry.name))
  }
  assert.equal(marker.integrity.totalBytes, marker.integrity.files.reduce((total, entry) => total + entry.bytes, 0))
  assert.equal(marker.integrity.files.some(entry => entry.name === 'export.complete.json'), false)

  const imported = await mounted.tools.get('scout_import').execute({
    caseId: 'persisted', sourceDir: '/tmp/scout-cases/persisted',
  }, execFor())
  assertSchemaConforms(mounted, 'scout_import', imported)
  assert.equal(imported.caseId, 'persisted')
  assert.equal(imported.complete, true)
  assert.equal(imported.counts.sources, 1)
  assert.equal(imported.counts.claims, 1)
  assert.equal(imported.decision, 'VERIFY')
})

test('a completed export contains the case_exported event it records, and extends stably', async () => {
  const fs = mockFs()
  const mounted = mountPlugin({ services: { fs } })
  await mounted.tools.get('scout_start').execute({
    caseId: 'faithful', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())

  const exportTool = mounted.tools.get('scout_export')
  await exportTool.execute({ caseId: 'faithful', targetDir: '/tmp/faithful' }, execFor())

  const firstTypes = fs.store.get('/tmp/faithful/events.jsonl').trim().split('\n').map(line => JSON.parse(line).type)
  assert.deepEqual(firstTypes, ['case_started', 'case_exported'])

  await mounted.tools.get('scout_import').execute({ caseId: 'faithful', sourceDir: '/tmp/faithful' }, execFor())
  await exportTool.execute({ caseId: 'faithful', targetDir: '/tmp/faithful' }, execFor())

  const secondTypes = fs.store.get('/tmp/faithful/events.jsonl').trim().split('\n').map(line => JSON.parse(line).type)
  assert.deepEqual(secondTypes, ['case_started', 'case_exported', 'case_imported', 'case_exported'])
})

test('an older export without a completion marker still imports but reports complete:false', async () => {
  const store = new Map()
  const legacy = exportCaseFiles(createCase({ caseId: 'legacy', companyName: 'Legacy Co', roleTitle: 'HR Head' }))
  for (const [fileName, content] of Object.entries(legacy)) {
    store.set(`/tmp/legacy/${fileName}`, content)
  }
  const mounted = mountPlugin({ services: { fs: mockFs(store) } })
  const imported = await mounted.tools.get('scout_import').execute({
    caseId: 'legacy', sourceDir: '/tmp/legacy',
  }, execFor())
  assert.equal(imported.complete, false)
  assert.equal(imported.caseId, 'legacy')
})

/* ------------------------------------------------------------------ *
 * autoPersist
 * ------------------------------------------------------------------ */

test('auto-persist reports success with the resolved directory on every mutation', async () => {
  const fs = mockFs()
  const mounted = mountPlugin({ config: { scoutDir: '/tmp/scout-cases', autoPersist: true }, services: { fs } })
  const started = await mounted.tools.get('scout_start').execute({
    caseId: 'auto', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())

  assertSchemaConforms(mounted, 'scout_start', started)
  assert.equal(started.persist.persisted, true)
  assert.equal(started.persist.targetDir, '/tmp/scout-cases/auto')
  assert.equal(started.persist.manifest.length, 7)
  assert.ok(fs.store.has('/tmp/scout-cases/auto/case.json'))
  assert.ok(fs.store.has('/tmp/scout-cases/auto/export.complete.json'))
  assert.match(fs.store.get('/tmp/scout-cases/auto/events.jsonl'), /"type":"case_exported"/)
})

test('auto-persist failure is surfaced instead of silently swallowed', async () => {
  const fs = mockFs(new Map(), { failWrites: 'disk full' })
  const mounted = mountPlugin({ config: { scoutDir: '/tmp/scout-cases', autoPersist: true }, services: { fs } })
  const started = await mounted.tools.get('scout_start').execute({
    caseId: 'failing', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())

  assertSchemaConforms(mounted, 'scout_start', started)
  assert.equal(started.persist.persisted, false)
  assert.match(started.persist.error, /disk full/)
  assert.match(renderedText(renderOutput(mounted, 'scout_start', started)), /PERSIST FAILED/)

  // A failed auto-persist must not claim that an export happened.
  const report = await mounted.tools.get('scout_report').execute({ caseId: 'failing' }, execFor())
  assert.match(report.report, /^# Example Co$/m)
  const exported = await mounted.tools.get('scout_export').execute({
    caseId: 'failing', targetDir: '/tmp/nope',
  }, execFor())
  assert.equal(exported.persisted, false)
  assert.equal(exported.complete, false)
  assert.match(exported.error, /disk full/)
})

test('auto-persist without a filesystem service degrades gracefully', async () => {
  const mounted = mountPlugin({ config: { scoutDir: '/tmp/scout-cases', autoPersist: true } })
  const started = await mounted.tools.get('scout_start').execute({
    caseId: 'no-fs', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())
  assert.equal(started.persist.persisted, false)
  assert.match(started.persist.error, /Filesystem service is unavailable/)
  const report = await mounted.tools.get('scout_report').execute({ caseId: 'no-fs' }, execFor())
  assert.match(report.report, /^# Example Co$/m)
})

/* ------------------------------------------------------------------ *
 * Late binding + rehydration
 * ------------------------------------------------------------------ */

test('optional services are resolved per call, not snapshotted at apply time', async () => {
  const mounted = mountPlugin()
  await mounted.tools.get('scout_start').execute({
    caseId: 'late', companyName: 'Late Co', roleTitle: 'HR Head', location: '',
  }, execFor())

  // Both optional services appear only after the plugin was applied.
  mounted.ctx.web = {
    async search() {
      return { sources: [{ url: 'https://example.com/late', title: 'Late result' }], truncated: false }
    },
  }
  const found = await mounted.tools.get('scout_search').execute({ caseId: 'late', query: 'late' }, execFor())
  assert.equal(found.counts.sources, 1)

  mounted.ctx.fs = mockFs()
  const exported = await mounted.tools.get('scout_export').execute({
    caseId: 'late', targetDir: '/tmp/late',
  }, execFor())
  assert.equal(exported.persisted, true)
})

test('a cache miss rehydrates the case from the export directory and records it', async () => {
  const store = new Map()
  const files = exportCaseFiles(createCase({ caseId: 'restored', companyName: 'Restored Co', roleTitle: 'HR Head' }))
  for (const [fileName, content] of Object.entries(files)) {
    store.set(`/tmp/scout-cases/restored/${fileName}`, content)
  }
  store.set('/tmp/scout-cases/restored/export.complete.json', '{"schemaVersion":"dsh-scout.export.v1","complete":true}\n')

  const mounted = mountPlugin({ config: { scoutDir: '/tmp/scout-cases' }, services: { fs: mockFs(store) } })
  const report = await mounted.tools.get('scout_report').execute({ caseId: 'restored' }, execFor())
  assert.match(report.report, /^# Restored Co$/m)

  const exported = await mounted.tools.get('scout_export').execute({
    caseId: 'restored', targetDir: '/tmp/out',
  }, execFor())
  assert.equal(exported.persisted, true)
  assert.match(store.get('/tmp/out/events.jsonl'), /"type":"case_rehydrated"/)
})

test('an unknown case reports the known cases and how to restore one', async () => {
  const mounted = mountPlugin({ services: { fs: mockFs() } })
  await mounted.tools.get('scout_start').execute({
    caseId: 'known', companyName: 'Known Co', roleTitle: 'HR Head', location: '',
  }, execFor())

  await assert.rejects(
    () => mounted.tools.get('scout_report').execute({ caseId: 'missing' }, execFor()),
    error => {
      assert.match(error.message, /Unknown case: missing/)
      assert.match(error.message, /Known cases in this session: known/)
      assert.match(error.message, /scout_import/)
      return true
    },
  )
})

/* ------------------------------------------------------------------ *
 * Ingestion, search, comparison
 * ------------------------------------------------------------------ */

test('scout_questions returns the derived question list', async () => {
  const mounted = mountPlugin()
  await mounted.tools.get('scout_start').execute({
    caseId: 'questions', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())
  const value = await mounted.tools.get('scout_questions').execute({ caseId: 'questions' }, execFor())
  assertSchemaConforms(mounted, 'scout_questions', value)
  assert.ok(value.questions.length > 0)
  assert.equal(new Set(value.questions).size, value.questions.length)
  assert.match(renderedText(renderOutput(mounted, 'scout_questions', value)), /1\. /)
})

test('scout_ingest batch-registers sources with inference and isolates errors', async () => {
  const mounted = mountPlugin()
  await mounted.tools.get('scout_start').execute({
    caseId: 'ingest', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())

  const result = await mounted.tools.get('scout_ingest').execute({
    caseId: 'ingest',
    itemsJson: JSON.stringify([
      { url: 'https://www.gsxt.gov.cn/company/1', title: 'Registry record' },
      { url: 'https://www.liepin.com/job/1', title: 'Job posting' },
      { url: 'https://example.com/unknown', title: 'Unclassified origin' },
      { url: 'https://example.com/bad-enum', title: 'Bad enum', sourceType: 'not-a-type' },
      { title: 'Missing url' },
    ]),
  }, execFor())

  assertSchemaConforms(mounted, 'scout_ingest', result)
  assert.equal(result.counts.sources, 3)
  assert.equal(result.counts.claims, 0)
  assert.equal(result.errors.length, 2, 'the invalid sourceType and the missing url are both reported')

  const report = (await mounted.tools.get('scout_report').execute({ caseId: 'ingest' }, execFor())).report
  assert.match(report, /gsxt\.gov\.cn/)
  assert.match(report, /工商登记 \| 官方\/权威来源/)
  assert.match(report, /招聘平台 \| 独立来源/)
  assert.match(report, /其他 \| 独立来源/)
})

test('scout_ingest reuses an already-registered URL instead of duplicating the source', async () => {
  const mounted = mountPlugin()
  await mounted.tools.get('scout_start').execute({
    caseId: 'dedupe', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())
  const ingest = mounted.tools.get('scout_ingest')
  const payload = JSON.stringify([{ url: 'https://example.com/report', title: 'Report' }])

  const first = await ingest.execute({ caseId: 'dedupe', itemsJson: payload }, execFor())
  assert.deepEqual(first.changed.ids, ['src-1'])
  const second = await ingest.execute({ caseId: 'dedupe', itemsJson: payload }, execFor())
  assert.deepEqual(second.changed.ids, ['src-1'], 'the same URL must reuse its source id')
  assert.equal(second.counts.sources, 1)
})

test('scout_ingest drafts claims from items and keeps claim ids collision-safe', async () => {
  const mounted = mountPlugin()
  await mounted.tools.get('scout_start').execute({
    caseId: 'draft', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())
  const result = await mounted.tools.get('scout_ingest').execute({
    caseId: 'draft',
    itemsJson: JSON.stringify([
      { url: 'https://example.com/a', claim: { text: 'The role exists.', dimension: 'role_existence', impact: 'blocking' } },
      { url: 'https://example.com/b', claim: { text: 'Reporting line is unclear.', dimension: 'reporting_line' } },
    ]),
  }, execFor())

  assert.equal(result.counts.claims, 2)
  assert.equal(new Set(result.changed.ids).size, result.changed.ids.length)
  const report = (await mounted.tools.get('scout_report').execute({ caseId: 'draft' }, execFor())).report
  assert.match(report, /The role exists\./)
  assert.match(report, /Reporting line is unclear\./)
})

test('scout_ingest rejects malformed claims without aborting the batch', async () => {
  const mounted = mountPlugin()
  await mounted.tools.get('scout_start').execute({
    caseId: 'reject', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())
  const result = await mounted.tools.get('scout_ingest').execute({
    caseId: 'reject',
    itemsJson: JSON.stringify([
      { url: 'https://example.com/a', claim: { text: 'Bad status.', dimension: 'risk', status: 'certain' } },
      { url: 'https://example.com/b', claim: { text: 'Bad dimension.', dimension: 'nonsense' } },
      { url: 'https://example.com/c', claim: 'not-an-object' },
      { url: 'https://example.com/d', claim: { text: 'No source can back E3.', dimension: 'risk', evidenceLevel: 'E3' } },
      { url: 'https://example.com/e', claim: { text: 'This one is fine.', dimension: 'risk' } },
    ]),
  }, execFor())

  assert.equal(result.counts.claims, 1)
  assert.equal(result.errors.length, 4)
  assert.equal(result.counts.sources, 5, 'a rejected claim must not undo its registered source')
})

test('scout_search registers provider results, dedupes them, and requires the web service', async () => {
  const withoutWeb = mountPlugin()
  await withoutWeb.tools.get('scout_start').execute({
    caseId: 'search', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())
  await assert.rejects(
    () => withoutWeb.tools.get('scout_search').execute({ caseId: 'search', query: 'x' }, execFor()),
    /Web search service is unavailable/,
  )

  let seenLimit
  const mounted = mountPlugin({
    services: {
      web: {
        async search(request) {
          seenLimit = request.maxResults
          return {
            sources: [
              { url: 'https://www.gsxt.gov.cn/a', title: 'Registry' },
              { url: 'https://example.com/b', title: 'Media' },
              { title: 'No url' },
              'not-an-object',
            ],
            truncated: true,
          }
        },
      },
    },
  })
  await mounted.tools.get('scout_start').execute({
    caseId: 'search', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())

  const searchTool = mounted.tools.get('scout_search')
  const first = await searchTool.execute({ caseId: 'search', query: 'example', limit: 99 }, execFor())
  assertSchemaConforms(mounted, 'scout_search', first)
  assert.equal(seenLimit, 10, 'limit must be capped at 10')
  assert.equal(first.counts.sources, 2)
  assert.equal(first.errors.length, 2, 'a source without a url and a non-object are both rejected')

  const second = await searchTool.execute({ caseId: 'search', query: 'example', limit: 5 }, execFor())
  assert.equal(second.counts.sources, 2, 're-running the same search must not duplicate sources')
})

test('scout_compare renders a comparison, dedupes ids and rejects a single case', async () => {
  const mounted = mountPlugin()
  const start = mounted.tools.get('scout_start')
  await start.execute({ caseId: 'a', companyName: 'Company A', roleTitle: 'HR Head', location: '' }, execFor())
  await start.execute({ caseId: 'b', companyName: 'Company B', roleTitle: 'HRBP', location: '' }, execFor())

  const compare = mounted.tools.get('scout_compare')
  const value = await compare.execute({ caseIds: 'a, a, b' }, execFor())
  assertSchemaConforms(mounted, 'scout_compare', value)
  assert.deepEqual(value.caseIds, ['a', 'b'])
  assert.match(value.report, /Company A/)
  assert.match(value.report, /Company B/)

  await assert.rejects(() => compare.execute({ caseIds: 'a' }, execFor()), /at least two distinct/)
  await assert.rejects(() => compare.execute({ caseIds: ' , ' }, execFor()), /No case ids provided/)
  await assert.rejects(() => compare.execute({ caseIds: 'a, missing' }, execFor()), /Unknown case: missing/)
})

/* ------------------------------------------------------------------ *
 * Config and evidence policy through the tool surface
 * ------------------------------------------------------------------ */

test('exports a schemastery Config with sensible defaults', () => {
  const resolved = new Config({})
  assert.equal(resolved.scoutDir, 'dsh-scout')
  assert.equal(resolved.autoPersist, false)
  assert.ok(Array.isArray(resolved.authorityHostSuffixes))
  assert.ok(resolved.authorityHostSuffixes.includes('gov.cn'))
})

test('custom authority host suffixes replace the E3 trust boundary', async () => {
  const mounted = mountPlugin({ config: { authorityHostSuffixes: ['example.gov'] } })
  await mounted.tools.get('scout_start').execute({
    caseId: 'authority', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())

  // The replacement list trusts example.gov ...
  const accepted = await mounted.tools.get('scout_add_source').execute({
    caseId: 'authority', sourceId: 'registry', sourceType: 'company_registry',
    title: 'Registry', url: 'https://registry.example.gov/co/1', evidenceLevel: 'E3',
  }, execFor())
  assert.equal(accepted.counts.sources, 1)

  // ... and no longer trusts the built-in gsxt origin.
  await assert.rejects(
    () => mounted.tools.get('scout_add_source').execute({
      caseId: 'authority', sourceId: 'gsxt', sourceType: 'company_registry',
      title: 'Gsxt', url: 'https://www.gsxt.gov.cn/co/9', evidenceLevel: 'E3',
    }, execFor()),
    /E3 sources require a supported registry/,
  )

  const verified = await mounted.tools.get('scout_verify_identity').execute({
    caseId: 'authority', legalEntity: 'Example Co Ltd', registrationNumber: '123',
    registeredRegion: 'Shenzhen', legalRepresentative: 'Zhang San',
    brandRelationship: 'Operating entity', sourceIds: 'registry',
  }, execFor())
  assert.equal(verified.identity, 'verified')

  assert.equal(isTrustedAuthorityUrl('https://www.gsxt.gov.cn/a', ['example.gov']), false)
  assert.equal(isTrustedAuthorityUrl('https://registry.example.gov/a', ['example.gov']), true)
})

test('the evidence constraints stay enforced through the tool surface', async () => {
  const mounted = mountPlugin()
  await mounted.tools.get('scout_start').execute({
    caseId: 'evidence', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())
  const addSource = mounted.tools.get('scout_add_source')
  const addClaim = mounted.tools.get('scout_add_claim')

  // A self-labelled E3 source outside a trusted authority origin is refused.
  await assert.rejects(
    () => addSource.execute({
      caseId: 'evidence', sourceId: 'fake', sourceType: 'company_registry',
      title: 'Fake registry', url: 'https://not-really-a-registry.example/', evidenceLevel: 'E3',
    }, execFor()),
    /E3 sources require a supported registry/,
  )

  await addSource.execute({
    caseId: 'evidence', sourceId: 'media', sourceType: 'independent_media',
    title: 'Media', url: 'https://example.com/media', evidenceLevel: 'E2',
  }, execFor())

  // A claim may not exceed its strongest source.
  await assert.rejects(
    () => addClaim.execute({
      caseId: 'evidence', claimId: 'c1', text: 'Over-claimed.', status: 'verified',
      evidenceLevel: 'E3', dimension: 'risk', impact: 'material', sourceIds: 'media',
      confidenceNote: 'No.', nextAction: 'Verify.',
    }, execFor()),
    /exceeds its strongest source/,
  )

  // A claim cannot be verified on E0.
  await assert.rejects(
    () => addClaim.execute({
      caseId: 'evidence', claimId: 'c2', text: 'No evidence.', status: 'verified',
      evidenceLevel: 'E0', dimension: 'risk', impact: 'material', sourceIds: 'media',
      confidenceNote: 'No.', nextAction: 'Verify.',
    }, execFor()),
    /at least E1/,
  )

  // A claim with no source must stay unknown / needs_verification.
  await assert.rejects(
    () => addClaim.execute({
      caseId: 'evidence', claimId: 'c3', text: 'Unsourced.', status: 'reported',
      evidenceLevel: 'E1', dimension: 'risk', impact: 'material', sourceIds: '',
      confidenceNote: 'No.', nextAction: 'Verify.',
    }, execFor()),
    /must remain unknown or needs_verification/,
  )

  const ok = await addClaim.execute({
    caseId: 'evidence', claimId: 'c4', text: 'Sourced finding.', status: 'reported',
    evidenceLevel: 'E2', dimension: 'risk', impact: 'material', sourceIds: 'media',
    confidenceNote: 'Independent media.', nextAction: 'Cross-check.',
  }, execFor())
  assertSchemaConforms(mounted, 'scout_add_claim', ok)
  assert.equal(ok.counts.claims, 1)
  assert.deepEqual(ok.nextActions, ['Cross-check.'])
})

test('inference helpers keep matching the documented classification', () => {
  assert.deepEqual(inferSourceType('https://www.gsxt.gov.cn/a'), { type: 'company_registry', inferred: true })
  assert.deepEqual(inferSourceType('https://www.liepin.com/a'), { type: 'job_posting', inferred: true })
  assert.equal(inferEvidenceLevel('https://www.gsxt.gov.cn/a', 'company_registry').evidenceLevel, 'E3')
  assert.equal(inferEvidenceLevel('https://example.com/a', 'other').evidenceLevel, 'E2')
})

/* ------------------------------------------------------------------ *
 * 0.9.1: coverage, language, normalized dedupe
 * ------------------------------------------------------------------ */

test('scout_report returns per-dimension coverage alongside the rendered report', async () => {
  const mounted = mountPlugin()
  await mounted.tools.get('scout_start').execute({
    caseId: 'coverage', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())

  const value = await mounted.tools.get('scout_report').execute({ caseId: 'coverage' }, execFor())
  assertSchemaConforms(mounted, 'scout_report', value)
  assert.equal(value.coverage.length, 11)
  assert.ok(value.coverage.every(entry => entry.untouched === true))
  const identity = value.coverage.find(entry => entry.dimension === 'identity')
  assert.deepEqual(identity, { dimension: 'identity', verified: 0, open: 0, untouched: true })
  assert.match(value.report, /## 附录 C · 调查覆盖度/)
})

test('the configured language drives the report, the questions and the structured value', async () => {
  const mounted = mountPlugin({ config: { language: 'en' } })
  await mounted.tools.get('scout_start').execute({
    caseId: 'english', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())

  const report = (await mounted.tools.get('scout_report').execute({ caseId: 'english' }, execFor())).report
  assert.match(report, /^> Role: [^|]+ \| Location: [^|]+ \| Decision: verify \(VERIFY\)$/m)
  assert.match(report, /## 30-second verdict/)
  assert.doesNotMatch(report, /判断|理由/)

  const questions = await mounted.tools.get('scout_questions').execute({ caseId: 'english' }, execFor())
  assert.ok(questions.questions.length > 0)
  assert.ok(questions.questions.some(question => /role|reporting|mandate|decision/i.test(question)))

  // The default deployment stays byte-compatible in Chinese.
  const chinese = mountPlugin()
  await chinese.tools.get('scout_start').execute({
    caseId: 'chinese', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())
  const zhReport = (await chinese.tools.get('scout_report').execute({ caseId: 'chinese' }, execFor())).report
  assert.match(zhReport, /^> 岗位：/m)

  const defaults = new Config({})
  assert.equal(defaults.language, 'zh-CN')
})

test('URL dedupe normalizes equivalents before creating a second source', async () => {
  const mounted = mountPlugin()
  await mounted.tools.get('scout_start').execute({
    caseId: 'normalized', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())
  const ingest = mounted.tools.get('scout_ingest')

  const first = await ingest.execute({
    caseId: 'normalized',
    itemsJson: JSON.stringify([{ url: 'https://Example.com/report/', title: 'Report' }]),
  }, execFor())
  const second = await ingest.execute({
    caseId: 'normalized',
    itemsJson: JSON.stringify([{ url: 'https://example.com/report', title: 'Report' }]),
  }, execFor())

  assert.deepEqual(second.changed.ids, first.changed.ids, 'host case and a trailing slash must not fork the source')
  assert.equal(second.counts.sources, 1)
})

/* ------------------------------------------------------------------ *
 * 0.9.1 verification fixes: marker integrity, rehydration strictness,
 * and the enforced render budget.
 * ------------------------------------------------------------------ */

test('the completion marker carries complete:false while an export is in flight', async () => {
  let failAfterMarker = false
  const store = new Map()
  const fs = {
    store,
    async resolve(path) {
      return { targetKey: path, displayPath: path }
    },
    async readText(target) {
      if (!store.has(target.displayPath)) throw new Error(`not found: ${target.displayPath}`)
      return store.get(target.displayPath)
    },
    async writeText(target, content) {
      if (failAfterMarker && target.displayPath.endsWith('claims.json')) throw new Error('disk full')
      store.set(target.displayPath, content)
      return { operation: 'create' }
    },
  }
  const mounted = mountPlugin({ services: { fs } })
  await mounted.tools.get('scout_start').execute({
    caseId: 'torn', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())

  // A first, complete export.
  const good = await mounted.tools.get('scout_export').execute({ caseId: 'torn', targetDir: '/tmp/torn' }, execFor())
  assert.equal(good.complete, true)
  assert.equal(JSON.parse(store.get('/tmp/torn/export.complete.json')).complete, true)

  // A later export that dies in the middle must not leave a stale "complete".
  failAfterMarker = true
  const bad = await mounted.tools.get('scout_export').execute({ caseId: 'torn', targetDir: '/tmp/torn' }, execFor())
  assert.equal(bad.persisted, false)
  assert.equal(bad.complete, false)
  assert.equal(
    JSON.parse(store.get('/tmp/torn/export.complete.json')).complete,
    false,
    'the marker must be invalidated before the payload is rewritten',
  )

  failAfterMarker = false
  const imported = await mounted.tools.get('scout_import').execute({ caseId: 'torn', sourceDir: '/tmp/torn' }, execFor())
  assert.equal(imported.complete, false, 'a mixed-generation directory must not report complete')
})

test('the completion marker records the export it belongs to', async () => {
  const fs = mockFs()
  const mounted = mountPlugin({ services: { fs } })
  await mounted.tools.get('scout_start').execute({
    caseId: 'marker', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())
  await mounted.tools.get('scout_export').execute({ caseId: 'marker', targetDir: '/tmp/marker' }, execFor())

  const marker = JSON.parse(fs.store.get('/tmp/marker/export.complete.json'))
  assert.equal(marker.caseId, 'marker')
  assert.equal(marker.complete, true)
  assert.deepEqual(marker.files, ['case.json', 'sources.json', 'claims.json', 'events.jsonl', 'report.md', 'report.json'])
  const eventLines = fs.store.get('/tmp/marker/events.jsonl').trim().split('\n')
  assert.equal(marker.eventCount, eventLines.length, 'marker must describe the events it shipped with')
})

test('lazy rehydration refuses an export that never completed', async () => {
  const store = new Map()
  const files = exportCaseFiles(createCase({ caseId: 'partial', companyName: 'Partial Co', roleTitle: 'HR Head' }))
  for (const [fileName, content] of Object.entries(files)) {
    store.set(`/tmp/scout-cases/partial/${fileName}`, content)
  }
  // The marker exists but was never re-asserted as complete.
  store.set('/tmp/scout-cases/partial/export.complete.json', '{"schemaVersion":"dsh-scout.export.v1","complete":false}\n')

  const mounted = mountPlugin({ config: { scoutDir: '/tmp/scout-cases' }, services: { fs: mockFs(store) } })
  await assert.rejects(
    () => mounted.tools.get('scout_report').execute({ caseId: 'partial' }, execFor()),
    /Unknown case: partial/,
    'an incomplete export must not silently become this session case state',
  )
  // The explicit import path still works, and says so honestly.
  store.set('/tmp/partial/export.complete.json', '{"schemaVersion":"dsh-scout.export.v1","complete":false}\n')
  for (const [fileName, content] of Object.entries(files)) {
    store.set(`/tmp/partial/${fileName}`, content)
  }
  const imported = await mounted.tools.get('scout_import').execute({ caseId: 'partial', sourceDir: '/tmp/partial' }, execFor())
  assert.equal(imported.complete, false)
})

test('the render budget holds even for pathologically long free-text fields', async () => {
  const mounted = mountPlugin()
  await mounted.tools.get('scout_start').execute({
    caseId: 'long', companyName: 'Example Co', roleTitle: 'HR Head', location: '',
  }, execFor())
  await mounted.tools.get('scout_add_source').execute({
    caseId: 'long', sourceId: 'media', sourceType: 'independent_media',
    title: 'Media', url: 'https://example.com/media', evidenceLevel: 'E2',
  }, execFor())

  const value = await mounted.tools.get('scout_add_claim').execute({
    caseId: 'long', claimId: 'c1', text: 'A very long next action.', status: 'reported',
    evidenceLevel: 'E2', dimension: 'risk', impact: 'material', sourceIds: 'media',
    confidenceNote: 'x'.repeat(400),
    nextAction: 'y'.repeat(3000),
  }, execFor())

  assert.equal(value.nextActions[0].length, 3000, 'the canonical value keeps the full text')
  const content = renderOutput(mounted, 'scout_add_claim', value)
  assert.ok(outputBytes(content) <= 1024, `render was ${outputBytes(content)} bytes`)
})

test('a language change re-localizes untouched case-authored copy but keeps user edits', async () => {
  const store = new Map()
  const seed = (caseId, dir, mutate) => {
    let scoutCase = createCase({ caseId, companyName: 'Example Co', roleTitle: 'HR Head' })
    if (mutate) scoutCase = mutate(scoutCase)
    for (const [fileName, content] of Object.entries(exportCaseFiles(scoutCase))) {
      store.set(`${dir}/${fileName}`, content)
    }
    store.set(`${dir}/export.complete.json`, '{"schemaVersion":"dsh-scout.export.v1","complete":true}\n')
  }
  seed('relabel', '/tmp/relabel')
  seed('edited', '/tmp/edited', scoutCase => ({
    ...scoutCase,
    decisionObjective: 'Prüfen, ob diese Rolle passt.',
  }))

  const mounted = mountPlugin({ config: { language: 'en' }, services: { fs: mockFs(store) } })
  const cjk = /[\u4e00-\u9fff]/

  const imported = await mounted.tools.get('scout_import').execute({ caseId: 'relabel', sourceDir: '/tmp/relabel' }, execFor())
  assert.equal(imported.complete, true)
  const report = (await mounted.tools.get('scout_report').execute({ caseId: 'relabel' }, execFor())).report
  assert.doesNotMatch(report, cjk, 'an en deployment must not render mixed-language case prose')
  assert.match(report, /^> Role: /m)
  const questions = await mounted.tools.get('scout_questions').execute({ caseId: 'relabel' }, execFor())
  assert.ok(questions.questions.every(question => !cjk.test(question)), 'interview questions must follow the deployment language')

  // The exported case.json now agrees with its own content language.
  const exported = await mounted.tools.get('scout_export').execute({ caseId: 'relabel', targetDir: '/tmp/relabel-out' }, execFor())
  assert.equal(exported.persisted, true)
  const caseJson = JSON.parse(store.get('/tmp/relabel-out/case.json'))
  assert.equal(caseJson.language, 'en')
  assert.doesNotMatch(caseJson.decisionObjective, cjk)

  // A value the user wrote is not a factory default and must survive untouched.
  await mounted.tools.get('scout_import').execute({ caseId: 'edited', sourceDir: '/tmp/edited' }, execFor())
  const edited = (await mounted.tools.get('scout_report').execute({ caseId: 'edited' }, execFor())).report
  assert.match(edited, /> (目标：|Objective: )Prüfen, ob diese Rolle passt\./)
})

/* ------------------------------------------------------------------ *
 * Optional seams: the /scout command and the scout Skill
 * ------------------------------------------------------------------ */

test('the /scout command and scout Skill register definitions the host accepts', async () => {
  const commands = []
  const skills = []
  mountPlugin({
    services: {
      commands: {
        register(definition) {
          commands.push(definition)
          return () => undefined
        },
      },
      skills: {
        register(definition) {
          skills.push(definition)
          return () => undefined
        },
      },
    },
  })

  // CommandDefinition: lowercase slug, non-empty description, function handler.
  assert.equal(commands.length, 1)
  const command = commands[0]
  assert.match(command.name, /^[a-z][a-z0-9_-]*$/, 'COMMAND_NAME requires a lowercase slug')
  assert.ok(command.description.trim().length > 0)
  assert.equal(typeof command.handler, 'function')

  // CommandResult: success carries optional text, error must carry text.
  const help = await command.handler({ rawInput: '', agent: { id: 'session-a' } })
  assert.equal(help.kind, 'success')
  assert.match(help.text, /\/scout status/)
  const missing = await command.handler({ rawInput: 'status nope', agent: { id: 'session-a' } })
  assert.equal(missing.kind, 'error')
  assert.equal(typeof missing.text, 'string')
  assert.ok(missing.text.length > 0)

  // SkillRegistration: name is kebab-case, description/content non-empty, and
  // `source` stays required — the registry defaults `provider` but never `source`,
  // so omitting it yields a summary whose declared non-optional source is undefined.
  assert.equal(skills.length, 1)
  const skill = skills[0]
  assert.match(skill.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'SKILL_NAME requires a kebab-case identifier')
  assert.ok(skill.description.trim().length > 0)
  assert.ok(skill.content.length > 0)
  assert.equal(typeof skill.source, 'string')
  assert.ok(skill.source.length > 0, 'source is required by SkillRegistration and is never defaulted')
  assert.deepEqual(skill.invocation, { modelInvocable: true, userInvocable: true })
})

test('an absent optional service only skips that registration', async () => {
  const skills = []
  mountPlugin({
    services: {
      skills: {
        register(definition) {
          skills.push(definition)
          return () => undefined
        },
      },
    },
  })
  // `commands` was never mounted, so nothing is registered for it and the plugin
  // still loads (the real binding leaves that child fiber pending).
  assert.equal(skills.length, 1)
})

// ---------------------------------------------------------------------------
// 0.9.4 regression coverage: host sandbox seam, source upgrades, ingest dedupe,
// identity tiers, start guard, and input validation.
// ---------------------------------------------------------------------------

const startArgs = (caseId, overrides = {}) => ({
  caseId, companyName: 'Example Co', roleTitle: 'HR Head', location: '', ...overrides,
})
const sessionExec = (cwd = '/workspace/desk') => ({
  agent: { id: 'session-a', session: { header: { cwd } } },
})

test('export passes DSH 0.4.1 write options and forwards the session sandbox policy to a confined filesystem backend', async () => {
  const workspace = '/workspace/desk'
  const writes = []
  const confinedFs = {
    async resolve(path) {
      return { targetKey: path, displayPath: path }
    },
    async readText() {
      throw new Error('not found')
    },
    async writeText(target, content, options, signal, sandboxPolicy) {
      // Mirrors @deepseek-ai/dsh-util-file-operations 0.4.1-alpha.1: the third
      // argument is required FsWriteOptions, not the optional legacy guard.
      if (
        typeof options !== 'object' || options === null
        || !Number.isInteger(options.createMode) || options.createMode < 0 || options.createMode > 0o777
      ) {
        throw new Error(`cannot write "${target.displayPath}": set createMode to an integer from 0o000 through 0o777 and put the write guard in options.expected`)
      }
      // Mirrors @deepseek-ai/dsh-fs-sandbox: a missing fifth argument means
      // "deployment-default root", which denies the session workspace.
      if (!sandboxPolicy) {
        throw new Error(`cannot write "${target.displayPath}": file access denied under workspace-write mode`)
      }
      if (!target.displayPath.startsWith(sandboxPolicy.workspaceRoot)) {
        throw new Error(`cannot write "${target.displayPath}": file access denied under workspace-write mode`)
      }
      writes.push({ path: target.displayPath, policy: sandboxPolicy, createMode: options.createMode })
    },
  }
  const sandboxPolicy = {
    resolve(request) {
      return {
        mode: 'workspace-write',
        workspaceRoot: request?.session?.header?.cwd ?? '/deployment-default',
        ...(request?.session ? { sessionId: 'session-a' } : {}),
      }
    },
  }
  const mounted = mountPlugin({ services: { fs: confinedFs, sandboxPolicy } })
  const exec = sessionExec(workspace)
  await mounted.tools.get('scout_start').execute(startArgs('sandbox'), exec)
  const exported = await mounted.tools.get('scout_export').execute({
    caseId: 'sandbox',
    targetDir: `${workspace}/cases/sandbox`,
  }, exec)
  assert.equal(exported.persisted, true)
  assert.equal(writes.length, 8, 'marker false + six payload files + marker true')
  assert.ok(writes.every(item => item.policy.workspaceRoot === workspace), 'the session workspace root is forwarded')
  assert.ok(writes.every(item => item.createMode === 0o644), 'new export files request mode 0644')
})

test('a confinement refusal carries an actionable hint instead of the raw mode text only', async () => {
  const mounted = mountPlugin({
    services: {
      fs: {
        async resolve(path) {
          return { targetKey: path, displayPath: path }
        },
        async readText() {
          throw new Error('not found')
        },
        async writeText() {
          throw new Error('cannot write "/x": file access denied under workspace-write mode')
        },
      },
    },
  })
  const exec = sessionExec('/workspace/desk')
  await mounted.tools.get('scout_start').execute(startArgs('denied'), exec)
  const exported = await mounted.tools.get('scout_export').execute({
    caseId: 'denied',
    targetDir: '/workspace/desk/cases/denied',
  }, exec)
  assert.equal(exported.persisted, false)
  assert.match(exported.error, /sandbox policy/)
  assert.match(exported.error, /writable path/)
})

test('re-ingesting a URL upgrades its metadata instead of silently dropping it', async () => {
  const mounted = mountPlugin({ services: { fs: mockFs() } })
  const exec = execFor()
  await mounted.tools.get('scout_start').execute(startArgs('upgrade'), exec)
  // First pass: the same official URL was classified as a generic page.
  await mounted.tools.get('scout_ingest').execute({
    caseId: 'upgrade',
    itemsJson: JSON.stringify([{
      url: 'https://www.gsxt.gov.cn/registry/upgrade-1',
      title: 'Registry record',
      sourceType: 'other',
      evidenceLevel: 'E2',
    }]),
  }, exec)
  // Second pass states the authoritative category + level for the same URL.
  const upgraded = await mounted.tools.get('scout_ingest').execute({
    caseId: 'upgrade',
    itemsJson: JSON.stringify([{
      url: 'https://www.gsxt.gov.cn/registry/upgrade-1',
      title: 'Registry record',
      sourceType: 'company_registry',
      evidenceLevel: 'E3',
    }]),
  }, exec)
  assert.equal(upgraded.counts.sources, 1, 'the URL is reused, not duplicated')
  const events = mounted.ctx.fs ? [] : []
  const report = await mounted.tools.get('scout_report').execute({ caseId: 'upgrade' }, exec)
  assert.match(report.report, /工商登记 \| 官方\/权威来源/)
})

test('an E3 upgrade still has to satisfy the authority policy', async () => {
  const mounted = mountPlugin({ services: { fs: mockFs() } })
  const exec = execFor()
  await mounted.tools.get('scout_start').execute(startArgs('upgrade-denied'), exec)
  await mounted.tools.get('scout_ingest').execute({
    caseId: 'upgrade-denied',
    itemsJson: JSON.stringify([{ url: 'https://example.com/page', sourceType: 'other', evidenceLevel: 'E2' }]),
  }, exec)
  const refused = await mounted.tools.get('scout_ingest').execute({
    caseId: 'upgrade-denied',
    itemsJson: JSON.stringify([{
      url: 'https://example.com/page', sourceType: 'company_registry', evidenceLevel: 'E3',
    }]),
  }, exec)
  assert.match(refused.errors[0].error, /E3 sources require a supported registry/)
})

test('re-running the same ingest batch does not duplicate claims', async () => {
  const mounted = mountPlugin({ services: { fs: mockFs() } })
  const exec = execFor()
  await mounted.tools.get('scout_start').execute(startArgs('dedupe'), exec)
  const batch = JSON.stringify([{
    url: 'https://www.qixin.com/brand/dedupe',
    title: 'Aggregator page',
    claim: { text: 'The company was founded in 2021.', dimension: 'company_and_founder' },
  }])
  const first = await mounted.tools.get('scout_ingest').execute({ caseId: 'dedupe', itemsJson: batch }, exec)
  const second = await mounted.tools.get('scout_ingest').execute({ caseId: 'dedupe', itemsJson: batch }, exec)
  assert.equal(first.counts.claims, 1)
  assert.equal(second.counts.claims, 1, 'the ledger does not double on a retried batch')
})

test('a new case still tells the model what to do next', async () => {
  const mounted = mountPlugin({ services: { fs: mockFs() } })
  const started = await mounted.tools.get('scout_start').execute(startArgs('next-actions'), execFor())
  assert.ok(started.nextActions.length >= 1)
  assert.match(started.nextActions.join(' '), /scout_search|scout_ingest/)
  const rendered = renderedText(renderOutput(mounted, 'scout_start', started))
  assert.match(rendered, /^next: /m)
})

test('start refuses to overwrite a completed export unless overwrite is explicit', async () => {
  const store = new Map()
  const first = mountPlugin({ services: { fs: mockFs(store) } })
  const exec = execFor()
  await first.tools.get('scout_start').execute(startArgs('guarded'), exec)
  await first.tools.get('scout_export').execute({ caseId: 'guarded' }, exec)

  const second = mountPlugin({ services: { fs: mockFs(store) } })
  await assert.rejects(
    () => second.tools.get('scout_start').execute(startArgs('guarded'), exec),
    /completed export already exists/,
  )
  const replaced = await second.tools.get('scout_start').execute(startArgs('guarded', { overwrite: true }), exec)
  assert.equal(replaced.ok, true)
})

test('start validates the case id and required labels', async () => {
  const mounted = mountPlugin({ services: { fs: mockFs() } })
  const exec = execFor()
  await assert.rejects(
    () => mounted.tools.get('scout_start').execute(startArgs('../escape/x'), exec),
    /Invalid caseId/,
  )
  await assert.rejects(
    () => mounted.tools.get('scout_start').execute(startArgs('blank-company', { companyName: '   ' }), exec),
    /companyName must not be blank/,
  )
  await assert.rejects(
    () => mounted.tools.get('scout_start').execute(startArgs('blank-role', { roleTitle: '' }), exec),
    /roleTitle must not be blank/,
  )
})

test('identity verification reaches a labelled tier and records per-field provenance', async () => {
  const mounted = mountPlugin({ services: { fs: mockFs() } })
  const exec = execFor()
  await mounted.tools.get('scout_start').execute(startArgs('tier'), exec)
  await mounted.tools.get('scout_ingest').execute({
    caseId: 'tier',
    itemsJson: JSON.stringify([
      { url: 'https://www.qixin.com/brand/tier-1', title: 'Registry aggregator A', sourceType: 'public_database', evidenceLevel: 'E2' },
      { url: 'https://apps.apple.com/cn/app/tier/id1', title: 'App Store listing', sourceType: 'company_official', evidenceLevel: 'E2' },
      { url: 'https://www.szns.gov.cn/news/tier-1', title: 'Government event report', sourceType: 'regulator', evidenceLevel: 'E3' },
    ]),
  }, exec)

  // A government page that only mentions the company cannot verify the
  // registration number: with field provenance the tier is corroborated.
  const corroborated = await mounted.tools.get('scout_verify_identity').execute({
    caseId: 'tier',
    legalEntity: 'Example Co Ltd',
    registrationNumber: '91440300TEST000001',
    registeredRegion: 'Shenzhen',
    legalRepresentative: 'Example Person',
    brandRelationship: 'Operating entity',
    sourceIds: 'src-1,src-2,src-3',
    fieldSources: JSON.stringify({
      legalEntity: 'src-1,src-3',
      registrationNumber: 'src-1',
      registeredRegion: 'src-1',
      legalRepresentative: 'src-1',
      brandRelationship: 'src-2',
    }),
  }, exec)
  assert.equal(corroborated.identity, 'corroborated')
  const report = await mounted.tools.get('scout_report').execute({ caseId: 'tier' }, exec)
  assert.match(report.report, /## 1\. 公司与主体/)
  assert.match(report.report, /已交叉核验/)
  assert.match(report.report, /统一社会信用代码=src-1/)
  assert.match(report.report, /已交叉核验：多个独立来源/)

  // A second independent E2 source can support the registration number, but
  // only an E3 registration source upgrades the tier to verified.
  await mounted.tools.get('scout_ingest').execute({
    caseId: 'tier',
    itemsJson: JSON.stringify([{
      url: 'https://www.gsxt.gov.cn/registry/tier-2', title: 'Official registry record',
      sourceType: 'company_registry', evidenceLevel: 'E3',
    }]),
  }, exec)
  const verified = await mounted.tools.get('scout_verify_identity').execute({
    caseId: 'tier',
    legalEntity: 'Example Co Ltd',
    registrationNumber: '91440300TEST000001',
    registeredRegion: 'Shenzhen',
    legalRepresentative: 'Example Person',
    brandRelationship: 'Operating entity',
    sourceIds: 'src-1,src-2,src-3,src-4',
    fieldSources: JSON.stringify({
      legalEntity: 'src-1,src-3',
      registrationNumber: 'src-4',
      registeredRegion: 'src-4',
      legalRepresentative: 'src-1',
      brandRelationship: 'src-2',
    }),
  }, exec)
  assert.equal(verified.identity, 'verified')
})

test('import rejects invalid evidence enums instead of casting them through', () => {
  const files = exportCaseFiles(createCase({ caseId: 'import-enum', companyName: 'Example Co', roleTitle: 'HR Head' }))
  const sources = JSON.parse(files['sources.json'])
  sources.push({ sourceId: 'bad', type: 'other', title: 'bad', url: null, capturedAt: null, evidenceLevel: 'E9', status: 'captured' })
  assert.throws(
    () => importCaseFromFiles({ ...files, 'sources.json': JSON.stringify(sources) }),
    /Invalid evidence level/,
  )
})

test('scout_search summarises new results by title and reuses them silently on repeat', async () => {
  const web = {
    async search() {
      return {
        sources: [
          { url: 'https://www.qixin.com/brand/render-1', title: '启信宝页面' },
          { url: 'https://apps.apple.com/cn/app/render/id1', title: 'App Store 页面' },
        ],
        truncated: false,
      }
    },
  }
  const mounted = mountPlugin({ services: { fs: mockFs(), web } })
  const exec = execFor()
  await mounted.tools.get('scout_start').execute(startArgs('search-render'), exec)
  const first = await mounted.tools.get('scout_search').execute({
    caseId: 'search-render', query: 'render', limit: 5,
  }, exec)
  const firstText = renderedText(renderOutput(mounted, 'scout_search', first))
  assert.match(firstText, /new: 启信宝页面 · (www\.)?qixin\.com/)
  assert.match(firstText, /App Store 页面 · apps\.apple\.com/)
  assert.equal(first.counts.sources, 2)

  const second = await mounted.tools.get('scout_search').execute({
    caseId: 'search-render', query: 'render', limit: 5,
  }, exec)
  assert.equal(second.counts.sources, 2, 'the same URLs are reused')
  assert.doesNotMatch(renderedText(renderOutput(mounted, 'scout_search', second)), /^new: /m)
})

test('the /scout export command honours targetDir and cold-start commands rehydrate', async () => {
  const store = new Map()
  const registrations = []
  const mountWithCommands = () => mountPlugin({
    config: { scoutDir: '/tmp/cmd-scout' },
    services: {
      fs: mockFs(store),
      commands: {
        register(definition) {
          registrations.push(definition)
          return () => undefined
        },
      },
    },
  })
  const agent = { id: 'session-a', session: { header: { cwd: '/workspace' } } }
  const exec = { agent }

  const first = mountWithCommands()
  await first.tools.get('scout_start').execute(startArgs('cmd-export'), exec)
  const handlerOf = () => registrations[registrations.length - 1].handler
  const exported = await handlerOf()({ rawInput: 'export cmd-export /tmp/cmd-out', agent })
  assert.equal(exported.kind, 'success')
  assert.match(exported.text, /exported to \/tmp\/cmd-out/)
  assert.ok(store.has('/tmp/cmd-out/export.complete.json'), 'targetDir token is honoured')

  // A second case exported with the default scoutDir must come back from disk
  // on a cold start; the command path used to answer "Unknown case".
  await first.tools.get('scout_start').execute(startArgs('cmd-cold'), exec)
  const defaultExport = await handlerOf()({ rawInput: 'export cmd-cold', agent })
  assert.equal(defaultExport.kind, 'success')
  assert.match(defaultExport.text, /exported to \/tmp\/cmd-scout\/cmd-cold/)

  registrations.length = 0
  mountWithCommands()
  const status = await handlerOf()({ rawInput: 'status cmd-cold', agent })
  assert.equal(status.kind, 'success')
  assert.match(status.text, /identity needs_verification/)
  assert.match(status.text, /· dsh-scout /)
})

test('scout_add_source rejects a URL already registered under another id', async () => {
  const mounted = mountPlugin({ services: { fs: mockFs() } })
  const exec = execFor()
  await mounted.tools.get('scout_start').execute(startArgs('dupe-url'), exec)
  const addSource = mounted.tools.get('scout_add_source')
  await addSource.execute({
    caseId: 'dupe-url', sourceId: 'a', sourceType: 'other', title: 'A',
    url: 'https://example.com/x', evidenceLevel: 'E2',
  }, exec)
  await assert.rejects(
    () => addSource.execute({
      caseId: 'dupe-url', sourceId: 'b', sourceType: 'public_database', title: 'B',
      url: 'https://example.com/x?utm_source=somewhere', evidenceLevel: 'E2',
    }, exec),
    /URL already registered as a/,
  )
})

test('import rejects invalid claim enums', () => {
  const files = exportCaseFiles(createCase({ caseId: 'import-claim-enum', companyName: 'Example Co', roleTitle: 'HR Head' }))
  const claims = JSON.parse(files['claims.json'])
  claims.push({
    claimId: 'bad', text: 'Bad claim', status: 'not-a-status', evidenceLevel: 'E2',
    dimension: 'risk', impact: 'material', sourceIds: [], confidenceNote: 'x', nextAction: 'y',
  })
  assert.throws(
    () => importCaseFromFiles({ ...files, 'claims.json': JSON.stringify(claims) }),
    /Invalid claim status/,
  )
})

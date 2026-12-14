#!/usr/bin/env node
/**
 * 0.9.6 acceptance run: drive a complete due-diligence case through the real
 * plugin surface and assert that the exported artifact is a *complete* research
 * report.
 *
 * What this exercises that the unit suite cannot:
 * - the host's confined-filesystem seam: every write must carry a per-call
 *   sandbox policy whose workspace root is the caller session's cwd (the P0
 *   desktop export failure);
 * - the end-to-end agent workflow shape: search -> ingest -> verify identity ->
 *   verify claims -> report -> export -> cold rehydration;
 * - report completeness as a product claim, not just a schema claim.
 *
 * The evidence fed through the tools is the real 深圳市流数科技有限公司 research
 * collected on 2026-11-07 (`notes/market-research-liushu.md`); the scripted
 * calls stand in for the model's tool choices, which is the same trade-off the
 * repo's existing `profile-smoke` gate documents.
 *
 * Usage: node scripts/acceptance-report.mjs [--keep]
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve as resolvePath } from 'node:path'
import { fileURLToPath } from 'node:url'
import { apply } from '../dist/index.js'

const REPO_ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_ROOT = join(REPO_ROOT, 'notes/acceptance-0.9.6')
const CASE_ID = 'liushu-tech-2026-11'
const EXPORT_DIR = join(OUT_ROOT, CASE_ID)
const KEEP = process.argv.includes('--keep')

const checks = []
const check = (name, fn) => {
  try {
    fn()
    checks.push({ name, ok: true })
  } catch (error) {
    checks.push({ name, ok: false, error: error instanceof Error ? error.message : String(error) })
    throw error
  }
}
const log = (message) => console.log(`• ${message}`)

/* ------------------------------------------------------------------ *
 * Host doubles: a confined filesystem (same contract as
 * @deepseek-ai/dsh-fs-sandbox) and a per-session sandbox policy.
 * ------------------------------------------------------------------ */

const session = { header: { cwd: REPO_ROOT } }
const sandboxPolicy = {
  resolve(request) {
    return {
      mode: 'workspace-write',
      workspaceRoot: request?.session?.header?.cwd ?? '/nonexistent-deployment-default',
      ...(request?.session ? { sessionId: 'acceptance' } : {}),
    }
  },
}
const writes = []
const confinedFs = {
  async resolve(path, opts = {}) {
    const displayPath = resolvePath(opts.cwd ?? REPO_ROOT, path)
    return { targetKey: displayPath, displayPath }
  },
  async readText(target) {
    return readFile(target.displayPath, 'utf8')
  },
  async writeText(target, content, intent, signal, policy) {
    assert.ok(policy, `write denied: no per-call sandbox policy for ${target.displayPath}`)
    const writable = target.displayPath.startsWith(policy.workspaceRoot) || target.displayPath.startsWith(tmpdir())
    assert.ok(writable, `write denied: ${target.displayPath} is outside ${policy.workspaceRoot}`)
    await mkdir(dirname(target.displayPath), { recursive: true })
    await writeFile(target.displayPath, content, 'utf8')
    writes.push(target.displayPath)
  },
}

/** The plugin's tool surface, mounted against a minimal Cordis-like context. */
function mount() {
  const registered = []
  const cases = []
  const ctx = {
    get(serviceName) {
      return this[serviceName]
    },
    tools: {
      register(tool) {
        registered.push(tool)
        return () => undefined
      },
    },
    effect(execute) {
      const result = execute()
      if (result && typeof result[Symbol.iterator] === 'function') cases.push(...result)
      else if (typeof result === 'function') cases.push(result)
    },
    inject(_dependencies, callback) {
      callback({ get() { return undefined }, effect() {} })
    },
    fs: confinedFs,
    sandboxPolicy,
    web: {
      async search() {
        return { sources: [], truncated: false }
      },
    },
  }
  apply(ctx, { scoutDir: OUT_ROOT, language: 'zh-CN' })
  return new Map(registered.map(tool => [tool.name, tool]))
}

const exec = { agent: { id: 'acceptance', session }, signal: undefined }
const call = async (tools, name, args) => {
  const tool = tools.get(name)
  assert.ok(tool, `tool not registered: ${name}`)
  return tool.execute(args, exec)
}
const rendered = (tools, name, value) =>
  (tools.get(name).output.render({}, value) ?? []).filter(block => block.type === 'text').map(block => block.text).join('')

/* ------------------------------------------------------------------ *
 * The case: real evidence collected for 深圳市流数科技有限公司.
 * ------------------------------------------------------------------ */

const SEARCH_FIXTURE = [
  {
    url: 'https://www.qixin.com/brand/00yu1x9y/0dbb8bea-98b6-4891-9e6b-e1389badae60',
    title: '流数科技_深圳市流数科技有限公司 - 启信宝',
  },
  {
    url: 'https://apps.apple.com/cn/app/difluid-cafe/id1634782098',
    title: 'DiFluid Cafe App - App Store（开发者：深圳市流数科技有限公司）',
  },
  {
    url: 'https://www.patentguru.com/cn/assignee/%E6%B7%B1%E5%9C%B3%E5%B8%82%E6%B5%81%E6%95%B0%E7%A7%91%E6%8A%80%E6%9C%89%E9%99%90%E5%85%AC%E5%8F%B8',
    title: '深圳市流数科技有限公司专利 - PatentGuru',
  },
  {
    url: 'https://www.chinaventure.com.cn/news/80/20221213/372612.html',
    title: '投中网：高瓴又投了一个天使轮 流数DiFluid智能硬件',
  },
  {
    url: 'https://www.qichamao.com/orgcompany/searchitemdtl/d1181d5087cd1243c4b838c832d7ae61.html',
    title: '深圳市流数科技有限公司 - 企查猫工商信息（注册资本变更）',
  },
  {
    url: 'https://www.szns.gov.cn/xxgk/qzfxxgkml/jryw/content/post_11320707.html',
    title: '南山区咖啡及茶饮产业座谈会（深圳南山区政府官网）',
  },
]

const INGEST_ITEMS = [
  {
    url: 'https://www.digitizefluid.com/',
    title: 'DiFluid 官网（咖啡与液体检测智能仪器）',
    sourceType: 'company_official',
    evidenceLevel: 'E2',
  },
  {
    url: 'http://epub.cnipa.gov.cn/patent/CN223742286U',
    title: 'CNIPA 专利页：一种刮粉器（深圳市流数科技有限公司）',
    sourceType: 'regulator',
    evidenceLevel: 'E2',
  },
  {
    url: 'https://www.zhaopin.com/jobdetail/CCL1324056630J40737272808.htm',
    title: '智联招聘：深圳市流数科技有限公司 平面设计师',
    sourceType: 'job_posting',
    evidenceLevel: 'E2',
  },
  {
    url: 'https://www.tianyancha.com/annualReport/4347904209/2025',
    title: '深圳市流数科技有限公司 2025 年报 - 天眼查',
    sourceType: 'public_database',
    evidenceLevel: 'E2',
  },
  {
    url: 'http://www.innocom.gov.cn/gqrdw/c101466/202501/8ec772ca005544dca37fd1956cfb3eb3/files/10f2d1702096481db34cf90e372c22da.pdf',
    title: '国家高新技术企业备案名单（innocom.gov.cn，GR202444200701）',
    sourceType: 'regulator',
    evidenceLevel: 'E2',
  },
  {
    url: 'https://kjxb.org/question/32425',
    title: '匿名面经：深圳市流数科技有限公司（kjxb.org）',
    sourceType: 'other',
    evidenceLevel: 'E1',
  },
]

const CLAIMS = [
  {
    url: SEARCH_FIXTURE[0].url,
    claim: {
      text: '深圳市流数科技有限公司统一社会信用代码 91440300MA5GMX9G9D，法定代表人彭倜，2021-03-15 成立，注册地深圳市龙华区大浪街道陶元社区陶吓锦华大厦 1602，经营状态存续。',
      dimension: 'identity',
      impact: 'material',
      status: 'reported',
    },
  },
  {
    url: SEARCH_FIXTURE[1].url,
    claim: {
      text: '品牌「流数科技 / DiFluid（滴叶）」对应深圳市流数科技有限公司：App Store 开发者信息、官网 digitizefluid.com、政府报道三处一致。',
      dimension: 'identity',
      impact: 'material',
      status: 'reported',
      interviewQuestion: '对外签约主体、品牌名与开票主体是否为同一家？',
    },
  },
  {
    url: INGEST_ITEMS[0].url,
    claim: {
      text: '产品为咖啡/液体检测智能仪器：RS/R1/R2 Extract 咖啡浓度仪、Omix Plus 多功能检测仪、OmniFlux 烘焙色度仪、Microbalance Ti 冲煮秤与 CoffeeOS / DiFluid Café App；官网在营，美国/欧洲仓发货。',
      dimension: 'product_and_technology',
      impact: 'material',
      status: 'reported',
      interviewQuestion: '目前收入主要来自哪几条产品线，硬件与软件订阅的占比是多少？',
    },
  },
  {
    url: INGEST_ITEMS[1].url,
    claim: {
      text: '该公司名下有多项专利：CN115236034B（同时测量液体折射率和浊度）、CN223742286U（刮粉器）、CN309905675S（咖啡布豆器）；CNIPA 页载明专利权人与注册地址。',
      dimension: 'product_and_technology',
      impact: 'material',
      status: 'reported',
    },
  },
  {
    url: SEARCH_FIXTURE[3].url,
    claim: {
      text: '2021-12-29 完成天使轮融资，投资方高瓴创投，金额未披露；2022 年报道其咖啡浓度仪+智能秤组合定价 1599 元，新品预购 12 小时近 500 单。',
      dimension: 'financing_and_commercialization',
      impact: 'material',
      status: 'reported',
      interviewQuestion: '目前融资到哪一轮、金额与投资方是谁，现金跑道还有多久？',
    },
  },
  {
    url: SEARCH_FIXTURE[4].url,
    claim: {
      text: '2026-08-27 工商变更：注册资本由 121.794872 万元增至 139.104 万元，同日新增 4 家机构股东（深圳普创、厦门弘行、合创萤火、厦门中南弘新）；无公开融资公告，属新一轮融资的间接证据。',
      dimension: 'financing_and_commercialization',
      impact: 'material',
      status: 'inferred',
      interviewQuestion: '2026 年 8 月的注册资本与股东变更对应的融资轮次、金额和用途是什么？',
    },
  },
  {
    url: INGEST_ITEMS[2].url,
    claim: {
      text: '参保人数 2024 年报 51 人、2025 年报 46 人；招聘平台公司卡标注 20-99 人、研发人员占比较高、A 轮。',
      dimension: 'organization_and_hr',
      impact: 'material',
      status: 'reported',
      interviewQuestion: '团队目前多少人、研发占比多少，过去一年离职率如何？',
    },
  },
  {
    url: INGEST_ITEMS[4].url,
    claim: {
      text: '国家高新技术企业，证书编号 GR202444200701（深圳市 2024 年第一批备案，2025-01-16 公告）。',
      dimension: 'organization_and_hr',
      impact: 'informational',
      status: 'reported',
    },
  },
  {
    url: INGEST_ITEMS[5].url,
    claim: {
      text: '匿名面经称该公司办公位置离地铁约 20 分钟、面试流程冗长、较看重英语口语且未告知薪资结构；内容为匿名自述、无法独立核实。',
      dimension: 'risk',
      impact: 'material',
      status: 'reported',
      interviewQuestion: '面试流程通常有几轮、英语口语在什么场景下使用、薪资结构如何构成？',
    },
  },
  {
    url: SEARCH_FIXTURE[4].url,
    claim: {
      text: '公开检索未发现失信被执行人、被执行人、经营异常或行政处罚记录（负向证据，不等于官方清零证明）。',
      dimension: 'risk',
      impact: 'informational',
      status: 'reported',
    },
  },
  {
    url: SEARCH_FIXTURE[0].url,
    claim: {
      text: '创始人彭倜（CEO）2016-2019 年任网龙网络算法研究员、2020-2021 年任南方科技大学研究助理；股东含彭倜 34.26%、洪小平 28.74%、乘数一号 15%、上海高瓴辰钧 13.33%。',
      dimension: 'company_and_founder',
      impact: 'material',
      status: 'reported',
      interviewQuestion: '创始团队的决策分工与股权结构在下一轮融资后会如何变化？',
    },
  },
]

const CLAIM_NOTES = [
  [/^2026-08-27 工商变更/, {
    confidenceNote: '同源工商变更记录，未见融资公告，按间接证据处理。',
    nextAction: '向 HR/创始人确认该次变更对应的融资轮次、金额与用途。',
  }],
  [/^匿名面经/, {
    confidenceNote: '匿名自述，无法独立核实，仅作面谈准备参考。',
    nextAction: '面试时确认流程轮次、英语使用场景与薪资结构。',
  }],
  [/^创始人彭倜/, {
    confidenceNote: '启信宝品牌页记载，尚未与官方披露核对。',
    nextAction: '下一轮融资后核对股权结构变化与管理层分工。',
  }],
  [/^国家高新技术企业/, {
    confidenceNote: '备案名单 PDF 索引命中，未见证书原件。',
    nextAction: '核对证书有效期与复审安排。',
  }],
  [/^公开检索未发现失信/, {
    confidenceNote: '第三方聚合站栏目为空，不等于官方清零。',
    nextAction: '签约前在官方信用平台再核一次。',
  }],
]
const claimsWithNotes = CLAIMS.map(item => {
  const match = CLAIM_NOTES.find(([pattern]) => pattern.test(item.claim.text))
  return match ? { ...item, claim: { ...item.claim, ...match[1] } } : item
})

const ROLE_CLAIMS = [
  {
    claimId: 'claim-role-existence',
    text: '用户关注的岗位未指定；公司在招「平面设计师」等岗位，说明存在招聘行为，但无法确认目标岗位是否真实在招。',
    dimension: 'role_existence',
    impact: 'material',
    status: 'unknown',
    evidenceLevel: 'E0',
    sourceIds: '',
    confidenceNote: '用户未指定岗位，属于输入缺失而非检索失败。',
    nextAction: '补岗位链接/JD，并通过 HR 确认编制与到岗时间。',
    interviewQuestion: '该岗位当前是否真实在招、编制是否已批、预计何时到岗？',
  },
  {
    claimId: 'claim-reporting',
    text: '汇报关系未知：公开信息无法确定该岗位的汇报线与团队规模。',
    dimension: 'reporting_line',
    impact: 'material',
    status: 'unknown',
    evidenceLevel: 'E0',
    sourceIds: '',
    confidenceNote: '公开渠道无组织与汇报线信息。',
    nextAction: '面试第一轮确认汇报对象与实线/虚线划分。',
    interviewQuestion: '这个岗位向谁汇报、汇报对象的决策权范围有多大？',
  },
  {
    claimId: 'claim-mandate',
    text: '岗位授权与职责边界未知：无法判断预算权、用人权与最终决定权。',
    dimension: 'mandate',
    impact: 'material',
    status: 'unknown',
    evidenceLevel: 'E0',
    sourceIds: '',
    confidenceNote: '无 JD、无公开授权信息。',
    nextAction: '面试时确认预算权、用人权与最终决定权。',
    interviewQuestion: '这个岗位能独立决定哪些事，预算和团队编制各是多少？',
  },
  {
    claimId: 'claim-role-fit',
    text: '岗位匹配度未知：本次未指定岗位，无法评估技能与经验匹配。',
    dimension: 'role_fit',
    impact: 'material',
    status: 'unknown',
    evidenceLevel: 'E0',
    sourceIds: '',
    confidenceNote: '岗位未定，无法评估匹配度。',
    nextAction: '补充 JD 后再评估技能与经验匹配。',
  },
  {
    claimId: 'claim-market',
    text: '市场与竞争格局未调查：咖啡数字化测量硬件的市场规模、竞品份额与公司相对位置均无证据。',
    dimension: 'market_and_competition',
    impact: 'material',
    status: 'unknown',
    evidenceLevel: 'E0',
    sourceIds: '',
    confidenceNote: '仅确认处于咖啡数字化测量赛道，未检索市场规模与份额。',
    nextAction: '补充竞品对比与市场规模数据。',
    interviewQuestion: '主要竞争对手是谁，公司的差异化与增长来源是什么？',
  },
]

async function main() {
  await rm(EXPORT_DIR, { recursive: true, force: true })
  await mkdir(OUT_ROOT, { recursive: true })
  const tools = mount()

  // 1. Start the case with the full legal name.
  const started = await call(tools, 'scout_start', {
    caseId: CASE_ID,
    companyName: '深圳市流数科技有限公司',
    roleTitle: '待定（本次以公司主体尽调为主）',
    location: '深圳',
  })
  check('scout_start creates a VERIFY case with a next action', () => {
    assert.equal(started.decision, 'VERIFY')
    assert.ok(started.nextActions.length >= 1, 'a new case still tells the model what to do next')
  })
  log(`started ${CASE_ID}: ${rendered(tools, 'scout_start', started).split('\n')[0]}`)

  // 2. Register the collected pages. The compact summary must say what
  // was found (titles), not only which ids were written.
  // Register the fixture sources through the real ingest path so ids and
  // capturedAt are produced by the plugin itself.
  const searchIngest = await call(tools, 'scout_ingest', {
    caseId: CASE_ID,
    itemsJson: JSON.stringify(SEARCH_FIXTURE.map(item => ({ ...item }))),
  })
  check('registered sources are summarised by title in the compact render', () => {
    assert.equal(searchIngest.counts.sources, SEARCH_FIXTURE.length)
    const text = rendered(tools, 'scout_ingest', searchIngest)
    assert.match(text, /changed: sources_added/, 'the compact summary still names the change')
    assert.match(text, /启信宝/, 'new source titles are visible to the model')
  })

  // 3. Ingest the remaining evidence and draft the claims.
  const ingested = await call(tools, 'scout_ingest', {
    caseId: CASE_ID,
    itemsJson: JSON.stringify([...INGEST_ITEMS, ...claimsWithNotes]),
  })
  const totalClaims = claimsWithNotes.length
  check('ingest registers sources + claims and reports both counts', () => {
    assert.equal(ingested.counts.claims, totalClaims)
    assert.equal(ingested.counts.sources, SEARCH_FIXTURE.length + INGEST_ITEMS.length)
    const text = rendered(tools, 'scout_ingest', ingested)
    assert.match(text, /\(\+\d+ sources, \+\d+ claims/, 'source and claim additions are split')
  })
  log(`ingested: ${ingested.counts.sources} sources / ${ingested.counts.claims} claims`)

  // 4. Identity: two independent registries support the credit number, an E3
  //    government page only supports the legal name -> corroborated, never
  //    presented as official verification.
  const verifiedIdentity = await call(tools, 'scout_verify_identity', {
    caseId: CASE_ID,
    legalEntity: '深圳市流数科技有限公司',
    registrationNumber: '91440300MA5GMX9G9D',
    registeredRegion: '广东省深圳市龙华区',
    legalRepresentative: '彭倜',
    brandRelationship: '品牌「流数科技 / DiFluid（滴叶）」的注册主体',
    sourceIds: 'src-1,src-2,src-5,src-6,src-7,src-8',
    fieldSources: JSON.stringify({
      legalEntity: 'src-1,src-6',
      registrationNumber: 'src-1,src-2,src-5',
      registeredRegion: 'src-1,src-5',
      legalRepresentative: 'src-1,src-5',
      brandRelationship: 'src-2,src-7',
    }),
  })
  check('identity is corroborated with per-field provenance (no E3 registration source)', () => {
    assert.equal(verifiedIdentity.identity, 'corroborated')
  })

  // 5. Verify the six claims that have two independent sources.
  const verifyPlan = [
    ['claim-1', 'src-1,src-2,src-5'],
    ['claim-2', 'src-1,src-2,src-6,src-7'],
    ['claim-3', 'src-7,src-3'],
    ['claim-4', 'src-3,src-8'],
    ['claim-5', 'src-2,src-4,src-5'],
    ['claim-7', 'src-9,src-10'],
  ]
  for (const [claimId, sourceIds] of verifyPlan) {
    await call(tools, 'scout_verify_claim', {
      caseId: CASE_ID,
      claimId,
      evidenceLevel: 'E2',
      sourceIds,
      confidenceNote: '两处以上独立公开来源交叉一致（工商聚合 + 官网/媒体/官方页）。',
      nextAction: '进入下一轮前以合同主体与最新工商页面复核。',
    })
  }
  log(`verified ${verifyPlan.length} claims against independent sources`)

  // 6. Role/market claims the research cannot answer before the interview.
  let finalEnvelope = ingested
  for (const item of ROLE_CLAIMS) {
    finalEnvelope = await call(tools, 'scout_add_claim', { caseId: CASE_ID, ...item })
  }

  // 7. The report must be complete.
  const report = await call(tools, 'scout_report', { caseId: CASE_ID })
  const text = report.report
  check('report opens with a 30-second verdict and a readable subject table', () => {
    assert.match(text, /^# 深圳市流数科技有限公司$/m)
    assert.match(text, /## 30 秒结论\n\n\*\*继续核验\*\*/)
    assert.match(text, /- 主体：深圳市流数科技有限公司（91440300MA5GMX9G9D）/)
    assert.match(text, /- 业务：/)
    assert.match(text, /\*\*最该先确认的 3 件事\*\*/)
    assert.match(text, /## 1\. 公司与主体（已确认）\n\n\| 项目 \| 内容 \|/)
    assert.match(text, /\| 核验等级 \| 已交叉核验：/)
  })
  check('the stage sections exist and cover all 11 dimensions', () => {
    assert.equal(report.coverage.length, 11)
    for (const heading of [
      '## 2. 已确认的事实（阶段：可直接使用）',
      '## 3. 线索与待确认（阶段：先别当事实）',
      '## 4. 风险与红旗（阶段：已识别）',
      '## 5. 面试问题（按主题，最多 12 条）',
      '## 6. 距离下一步还差什么',
      '## 附录 A · 来源表',
      '## 附录 B · 主张台账（技术可追溯）',
      '## 附录 C · 调查覆盖度',
      '## 附录 D · 术语表',
    ]) {
      assert.ok(text.includes(heading), `report is missing ${heading}`)
    }
    const coverage = text.slice(text.indexOf('## 附录 C · 调查覆盖度'), text.indexOf('## 附录 D · 术语表'))
    for (const label of ['主体身份', '岗位真实性', '汇报关系', '授权与职责', '公司与创始人', '产品与技术', '市场与竞争', '融资与商业化', '组织与人力', '风险', '岗位匹配度']) {
      assert.ok(coverage.includes(`- ${label}`), `coverage is missing ${label}`)
    }
  })
  check('the body speaks human labels: no E-codes, no source ids, no internal statuses', () => {
    const body = text.slice(0, text.indexOf('## 附录 A · 来源表'))
    assert.doesNotMatch(body, /\bE[0-3]\b/, 'the reader-facing body must not expose evidence codes')
    assert.doesNotMatch(body, /src-\d+/, 'the reader-facing body must not expose source ids')
    const internal = body.match(/\b(verified|reported|inferred|contradicted|needs_verification|blocking|material|informational)\b/i)
    assert.equal(internal, null, `the reader-facing body must not expose internal enum values (got ${internal?.[0]} at ${internal?.index})`)
    assert.match(body, /已核验|有报道|推断|未知/)
    assert.match(text, /\| E3 \| 官方\/权威来源 \|/)
  })
  check('sources and ledger appendices keep the audit trail', () => {
    assert.match(text, /- src-1: https:\/\/www\.qixin\.com/)
    // The plugin stamps every source with the run date, so match the appendix
    // against the report's own evidence date instead of pinning the release
    // day (a pinned literal turns this gate red on every later run).
    const evidenceDate = text.match(/证据截至：(\d{4}-\d{2}-\d{2})/)?.[1]
    assert.ok(evidenceDate, 'the report header must state its evidence date')
    assert.match(text, new RegExp(`\\| src-1 \\| .* \\| 公开数据库 \\| 独立来源 \\| [^|]+ \\| ${evidenceDate} \\| \\d+ \\|`))
    assert.match(text, new RegExp(`\\| src-6 \\| .* \\| 政府/监管 \\| 官方/权威来源 \\| [^|]+ \\| ${evidenceDate} \\| \\d+ \\|`))
    assert.match(text, /## 附录 B · 主张台账[\s\S]*已核验 · 独立来源/)
    assert.match(text, /统一社会信用代码=src-1, src-2, src-5/)
  })
  check('interview questions are real questions, grouped, capped, and never research actions', () => {
    const block = text.slice(text.indexOf('## 5. 面试问题'), text.indexOf('## 6. 距离下一步还差什么'))
    const questions = block.split('\n').filter(line => line.startsWith('- '))
    assert.equal(questions.length, 12)
    assert.ok(questions.every(q => q.trim().length > 8))
    assert.ok(!block.includes('核验该主张并补充独立来源'))
    assert.ok(!block.includes('下一步'))
    assert.match(block, /### 岗位与团队/)
    assert.match(block, /### 资本与现金/)
    assert.match(block, /- 这个岗位在前三个月最重要的业务结果是什么？/)
    assert.match(block, /- 主要竞争对手是谁，公司的差异化与增长来源是什么？/)
  })
  log(`report: ${report.decision}, ${report.coverage.length} dimensions, complete sections`)

  check('the report is a complete, self-auditing dossier', () => {
    assert.ok(report.completeness.score >= 50, `a research-complete case must score >= 50, got ${report.completeness.score}`)
    assert.match(report.completeness.grade, /^[A-D]$/)
    assert.equal(report.reportJson.schemaVersion, 'dsh-scout.report.v1')
    assert.equal(report.reportJson.completeness.score, report.reportJson.audit.score)
    for (const heading of [
      '## 报告完整度',
      '## 7. 决策依据（为什么是这个判断）',
      '## 8. 证据质量（这份报告靠什么支撑）',
      '## 9. 未知项（明确写出来）',
      '## 10. 下一步行动（按优先级）',
      '## 证据审计',
      '## 附录 E · 事件时间线',
    ]) {
      assert.ok(text.includes(heading), `report is missing ${heading}`)
    }
    assert.ok(report.reportJson.evidence.sources.length === 12)
    assert.ok(report.reportJson.nextActions.length >= 1, 'a VERIFY case must carry an executable next action')
  })

  // 8. Export into the session workspace (the P0 path) and check the artifact.
  const exported = await call(tools, 'scout_export', { caseId: CASE_ID })
  check('export writes seven names into the workspace under the session policy', () => {
    assert.equal(exported.persisted, true, exported.error ?? 'persist failed')
    assert.equal(exported.complete, true)
    assert.equal(exported.targetDir, EXPORT_DIR)
  })
  const files = await readdir(EXPORT_DIR)
  check('export directory contains the six data files plus the marker', () => {
    for (const name of ['case.json', 'sources.json', 'claims.json', 'events.jsonl', 'report.md', 'report.json', 'export.complete.json']) {
      assert.ok(files.includes(name), `missing ${name}`)
    }
  })
  const marker = JSON.parse(await readFile(join(EXPORT_DIR, 'export.complete.json'), 'utf8'))
  const events = (await readFile(join(EXPORT_DIR, 'events.jsonl'), 'utf8')).trim().split('\n')
  const exportedReport = await readFile(join(EXPORT_DIR, 'report.md'), 'utf8')
  const exportedReportJson = JSON.parse(await readFile(join(EXPORT_DIR, 'report.json'), 'utf8'))
  check('marker is complete and its eventCount matches events.jsonl', () => {
    assert.equal(marker.complete, true)
    assert.equal(marker.eventCount, events.length)
  })
  check('exported report.md is byte-equal to scout_report output', () => {
    assert.equal(exportedReport, text, 'report.md must equal the scout_report artifact')
  })
  check('report.json mirrors the dossier and the manifest hashes every file', () => {
    assert.equal(exportedReportJson.schemaVersion, 'dsh-scout.report.v1')
    assert.equal(exportedReportJson.case.caseId, CASE_ID)
    assert.equal(exportedReportJson.completeness.score, report.completeness.score)
    assert.equal(exported.manifest.length, 7)
    assert.equal(exported.totalBytes, exported.manifest.reduce((total, entry) => total + entry.bytes, 0))
    for (const entry of exported.manifest) {
      const content = readFileSync(join(EXPORT_DIR, entry.name))
      assert.equal(createHash('sha256').update(content).digest('hex'), entry.sha256, `manifest hash mismatch for ${entry.name}`)
    }
  })
  check('every export write carried the session sandbox policy', () => {
    assert.ok(writes.length >= 8, 'marker false + 6 files + marker true')
    assert.ok(writes.every(path => path.startsWith(EXPORT_DIR)), 'all writes stayed inside the export dir')
  })

  // 9. Cold rehydration: a fresh mount must restore the case from disk.
  const coldTools = mount()
  const coldReport = await call(coldTools, 'scout_report', { caseId: CASE_ID })
  check('cold start rehydrates the case from the workspace export', () => {
    assert.equal(coldReport.decision, report.decision)
    assert.equal(coldReport.report, text)
  })
  // A fresh mount that has NOT touched the case would silently replace the
  // on-disk export before 0.9.4; now it refuses unless overwrite is explicit.
  const guardTools = mount()
  await assert.rejects(
    () => call(guardTools, 'scout_start', {
      caseId: CASE_ID, companyName: 'X', roleTitle: 'Y', location: '',
    }),
    /completed export already exists/,
  )
  log('cold rehydration works; same-name start is guarded on disk')

  // 10. Summary artifact.
  const summary = [
    '# 0.9.6 验收运行（acceptance-report.mjs）',
    '',
    `- 运行时间：${new Date().toISOString()}`,
    `- case：${CASE_ID}（深圳市流数科技有限公司，岗位未指定）`,
    `- 决策：${report.decision}`,
    `- 来源 ${finalEnvelope.counts.sources} 个 / 主张 ${finalEnvelope.counts.claims} 条（其中 ${finalEnvelope.counts.verified} 条 verified）`,
    `- 导出目录：${EXPORT_DIR}（marker complete: true，events ${events.length} 行）`,
    '',
    '## 断言结果',
    '',
    ...checks.map(item => `- ${item.ok ? 'PASS' : 'FAIL'} — ${item.name}`),
    '',
  ].join('\n')
  await writeFile(join(OUT_ROOT, 'summary.md'), summary, 'utf8')

  console.log('\n' + summary)
  console.log(`全部 ${checks.length} 项断言通过；导出的报告：${join(EXPORT_DIR, 'report.md')}`)
}

main().catch(async error => {
  console.error('\nACCEPTANCE FAILED:', error)
  console.error(`已完成 ${checks.filter(item => item.ok).length} 项断言，最后失败：${checks.at(-1)?.name}`)
  if (!KEEP) process.exitCode = 1
})

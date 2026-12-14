/**
 * Localized strings for every human-facing dsh-scout surface.
 *
 * `zh-CN` is the default language and its strings must stay byte-identical to the
 * pre-0.9.1 output; `en` is additive. This module only imports types so that
 * `model.ts` can import it at runtime without creating an import cycle.
 */
import type {
  ClaimDimension,
  ClaimImpact,
  ClaimStatus,
  Decision,
  EvidenceLevel,
  IdentityField,
  ScoutEventType,
  SourceType,
} from './model.js'
import type { AuditIssueCode, AuditSeverity, CompletenessGapCode, CompletenessGrade } from './completeness.js'

export const SCOUT_LANGUAGES = ['zh-CN', 'en'] as const
export type ScoutLanguage = typeof SCOUT_LANGUAGES[number]

export function isScoutLanguage(value: unknown): value is ScoutLanguage {
  return typeof value === 'string' && (SCOUT_LANGUAGES as readonly string[]).includes(value)
}

/** Resolve any value to a supported language, falling back to the `zh-CN` default. */
export function normalizeScoutLanguage(value: unknown): ScoutLanguage {
  return isScoutLanguage(value) ? value : 'zh-CN'
}

/** Fill `{placeholder}` slots in a localized template; unknown slots stay verbatim. */
export function formatScoutString(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = values[key]
    return value === undefined ? match : String(value)
  })
}

export interface ScoutStrings {
  language: ScoutLanguage
  /** Header labels of the evidence report. */
  header: {
    decision: string
    reason: string
    objective: string
    evidenceSummary: string
  }
  /** Section headings shared by the report. */
  headings: {
    supportingEvidence: string
    unresolvedRisks: string
    roleHypotheses: string
    verificationChecklist: string
    claimLedger: string
    sources: string
    coverage: string
    identity: string
    interviewQuestions: string
  }
  /** Verified-subject block (legal entity, registration number, tier, provenance). */
  identity: {
    legalEntity: string
    registrationNumber: string
    region: string
    representative: string
    brandRelationship: string
    tier: string
    tiers: Record<'verified' | 'corroborated' | 'needs_verification', string>
    fieldLabels: Record<IdentityField, string>
    evidence: string
    fieldEvidence: string
    unknown: string
  }

  /**
   * Stage-based report (0.9.4 readability rework). The report body speaks the
   * reader's language: no E-codes, no source ids, no internal status enums.
   */
  report: {
    meta: {
      role: string
      location: string
      evidenceAsOf: string
      decision: string
      objective: string
      unknownLocation: string
      caseId: string
      reportVersion: string
      completeness: string
      evidenceBasis: string
    }
    readingGuide: string
    confidenceLegend: string
    quick: {
      heading: string
      entity: string
      entityUnverified: string
      business: string
      businessUnknown: string
      capital: string
      capitalSuffix: string
      capitalUnknown: string
      confirmHeading: string
      confirmIdentity: string
      confirmRole: string
      confirmRisk: string
    }
    sections: {
      identity: string
      confirmed: string
      open: string
      risk: string
      interview: string
      gap: string
      completeness: string
      decisionBasis: string
      evidenceQuality: string
      unknowns: string
      nextActions: string
      appendixSources: string
      appendixLedger: string
      appendixCoverage: string
      appendixGlossary: string
      appendixTimeline: string
    }
    completeness: {
      scoreLine: string
      gradeLabels: Record<CompletenessGrade, string>
      evidenceLine: string
      missingHeading: string
      missingNone: string
      nextGrade: string
      maxGrade: string
      gaps: Record<CompletenessGapCode, string>
    }
    decisionBasis: {
      supportHeading: string
      blockerHeading: string
      flipHeading: string
      supportIdentity: string
      supportCorroborated: string
      supportVerified: string
      blockerIdentity: string
      blockerOpen: string
      blockerContradiction: string
      blockerDimension: string
      flipIdentity: string
      flipDimension: string
      flipContradiction: string
      flipProceed: string
      flipKeep: string
      none: string
    }
    evidenceQuality: {
      summary: string
      citationLine: string
      claimLine: string
      dimensionLine: string
      singleSourceHeading: string
      singleSourceItem: string
      none: string
    }
    unknowns: {
      untouchedLine: string
      claimHeading: string
      claimItem: string
      none: string
    }
    nextActions: {
      item: string
      why: string
      none: string
    }
    audit: {
      heading: string
      scoreLine: string
      clean: string
      issueLine: string
      fixLine: string
      severity: Record<AuditSeverity, string>
      codes: Record<AuditIssueCode, { message: string; fix: string }>
    }
    eventTypes: Record<ScoutEventType, string>
    themes: { business: string; capital: string; organization: string }
    openSubheads: { interview: string; external: string; conflict: string }
    labels: { ask: string; nextStep: string; advice: string; tier: string; means: string; identityEvidence: string }
    tier: {
      verified: string
      corroborated: string
      unverified: string
      meansVerified: string
      meansOther: string
    }
    confirmedItem: string
    captured: string
    openInterviewLine: string
    openExternalLine: string
    riskLine: string
    gapLine: { why: string; toProceed: string; minActions: string; identityItem: string }
    decisionSentences: {
      proceed: string
      identity: string
      corroborated: string
      unresolved: string
      stop: string
    }
    questionThemes: { role: string; capital: string; product: string; process: string; general: string }
    questionKeywords: { role: string[]; capital: string[]; product: string[]; process: string[] }
    tableHeaders: {
      item: string
      value: string
      id: string
      source: string
      type: string
      level: string
      capturedAt: string
      summary: string
      stage: string
      impact: string
      next: string
      code: string
      label: string
      meaning: string
      confidence: string
      history: string
      host: string
      citations: string
    }
    coverage: { untouched: string; openOnly: string; verified: string; withOpen: string }
    sourceTypes: Record<SourceType, string>
    levelLabels: Record<EvidenceLevel, string>
    levelMeanings: Record<EvidenceLevel, string>
    statusMeanings: Partial<Record<ClaimStatus, string>>
    empty: { noVerified: string; noOpen: string; noRisks: string; noQuestions: string }
  }
  /** Claim rendering templates. */
  claim: {
    line: string
    noSourceIds: string
    history: string
    checklistLine: string
  }
  /** Placeholders for empty sections. */
  empty: {
    noSources: string
    noClaims: string
    noSupportingEvidence: string
    noUnresolvedRisks: string
    noRoleHypotheses: string
    noChecklistItems: string
  }
  /** Investigation coverage block. */
  coverage: {
    entry: string
    identityEntry: string
    untouchedLine: string
    yes: string
    no: string
    none: string
    separator: string
  }
  /** Decision labels for the three decision states. */
  decisions: Record<Decision, string>
  /** One line per decision reason code; the missing-dimension one is a template. */
  decisionReasons: {
    identity: string
    identityCorroborated: string
    identityCorroboratedClear: string
    unresolved: string
    missingDimension: string
    proceed: string
    blockingContradiction: string
  }
  statuses: Record<ClaimStatus, string>
  evidenceLevels: Record<EvidenceLevel, string>
  impacts: Record<ClaimImpact, string>
  dimensions: Record<ClaimDimension, string>
  /** One interview question per dimension when the dimension has no verified evidence. */
  questions: Record<ClaimDimension, string>
  defaults: {
    decisionObjective: string
    fitQuestion: string
    /** @deprecated Since 0.9.6 the canonical identity reason is the only wording; kept as an alias for existing consumers. */
    initialDecisionReason: string
    interviewQuestions: string[]
  }
  /** Defaults for claims drafted by the `scout_ingest` batch path. */
  ingest: {
    /** Template with a `{sourceId}` placeholder. */
    autoConfidenceNote: string
    autoNextAction: string
  }
  /** Fallback next actions for a case that has no open claim yet. */
  nextActions: {
    verifyIdentity: string
    collectSources: string
    missingDimension: string
    conclude: string
  }
  comparison: {
    title: string
    overviewHeading: string
    summary: string
    countsSuffix: string
    identityVerified: string
    identityCorroborated: string
    identityUnverified: string
    decisionTableHeading: string
    tableHeader: string
    tableSeparator: string
    tableRow: string
    verifiedMark: string
    unverifiedMark: string
    detailHeading: string
    detailTitle: string
    verifiedHeading: string
    openHeading: string
    noVerified: string
    noOpen: string
    openItem: string
    questionsHeading: string
    completenessHeading: string
    completenessTableHeader: string
    completenessTableSeparator: string
    completenessRow: string
    coverageHeading: string
    coverageTableHeader: string
    coverageTableSeparator: string
    coverageRow: string
    topGap: string
    noGap: string
    disclaimer: string
  }
  reportDisclaimer: string
}

const ZH_CN: ScoutStrings = {
  language: 'zh-CN',
  header: {
    decision: '- 判断：**{decision}**',
    reason: '- 理由：{reason}',
    objective: '- 目标：{objective}',
    evidenceSummary: '- 证据概况：{summary}',
  },
  headings: {
    supportingEvidence: '## Key supporting evidence (up to 3)',
    unresolvedRisks: '## Blocking or unresolved risks (up to 3)',
    roleHypotheses: '## Role task and authority hypotheses',
    verificationChecklist: '## Verification checklist',
    claimLedger: '## Claim ledger',
    sources: '## Sources',
    coverage: '## Coverage',
    identity: '## 主体核验',
    interviewQuestions: '## Interview questions',
  },
  identity: {
    legalEntity: '- 法定主体：{value}',
    registrationNumber: '- 统一社会信用代码：{value}',
    region: '- 注册地：{value}',
    representative: '- 法定代表人：{value}',
    brandRelationship: '- 品牌关系：{value}',
    tier: '- 核验等级：{value}',
    tiers: {
      verified: '已核验（官方/权威来源支撑注册号）',
      corroborated: '已交叉核验（多源一致；非官方登记核验）',
      needs_verification: '未核验',
    },
    fieldLabels: {
      legalEntity: '法定主体',
      registrationNumber: '统一社会信用代码',
      registeredRegion: '注册地',
      legalRepresentative: '法定代表人',
      brandRelationship: '品牌关系',
    },
    evidence: '- 证据来源：{value}',
    fieldEvidence: '- {field} 证据：{value}',
    unknown: '未知',
  },
  report: {
    meta: {
      role: '岗位',
      location: '地点',
      evidenceAsOf: '证据截至',
      decision: '判断',
      objective: '目标',
      unknownLocation: '未指定',
      caseId: '案例',
      reportVersion: '报告版本',
      completeness: '完整度',
      evidenceBasis: '证据基准',
    },
    readingGuide: '> 阅读顺序：30 秒结论 → 主体 → 已确认事实 → 待确认 → 风险 → 面试问题 → 附录（证据台账）',
    confidenceLegend: '> 可信度：已核实=多来源一致；有报道=单一来源；推断=由事实推出；未知=没查到；未找到证据=不代表不存在',
    quick: {
      heading: '## 30 秒结论',
      entity: '主体：{entity}（{registrationNumber}），{region}，法人 {representative}——已核实。',
      entityUnverified: '主体：{entity}——尚未核验。',
      business: '业务：{text}（已核实）',
      businessUnknown: '业务：公开信息未形成可核实的产品描述。',
      capital: '资本：{text}{suffix}',
      capitalSuffix: '；另有 {count} 条融资/工商变更线索。',
      capitalUnknown: '资本：未找到公开融资信息。',
      confirmHeading: '**最该先确认的 3 件事**',
      confirmIdentity: '取得官方登记证据（营业执照或工商公示页），确认合同主体与信用代码',
      confirmRole: '确认岗位是否真实在招、汇报给谁、有多大授权（只能见面问）',
      confirmRisk: '核实口碑/面试流程类单方说法（不影响主体，但影响体验预期）',
    },
    sections: {
      identity: '## 1. 公司与主体（已确认）',
      confirmed: '## 2. 已确认的事实（阶段：可直接使用）',
      open: '## 3. 线索与待确认（阶段：先别当事实）',
      risk: '## 4. 风险与红旗（阶段：已识别）',
      interview: '## 5. 面试问题（按主题，最多 12 条）',
      gap: '## 6. 距离下一步还差什么',
      completeness: '## 报告完整度',
      decisionBasis: '## 7. 决策依据（为什么是这个判断）',
      evidenceQuality: '## 8. 证据质量（这份报告靠什么支撑）',
      unknowns: '## 9. 未知项（明确写出来）',
      nextActions: '## 10. 下一步行动（按优先级）',
      appendixSources: '## 附录 A · 来源表',
      appendixLedger: '## 附录 B · 主张台账（技术可追溯）',
      appendixCoverage: '## 附录 C · 调查覆盖度',
      appendixGlossary: '## 附录 D · 术语表',
      appendixTimeline: '## 附录 E · 事件时间线',
    },
    completeness: {
      scoreLine: '**{score}/100 · {grade} 级** — {label}',
      gradeLabels: {
        A: 'A · 决策级完整',
        B: 'B · 可决策，仍有少量缺口',
        C: 'C · 有方向，证据不足',
        D: 'D · 仅有骨架',
      },
      evidenceLine: '- 证据面：{sources} 个来源（官方 {e3} / 独立 {e2} / 单方 {e1} / 未找到 {e0}）· 独立域名 {hosts} 个 · 已核验 {verified} / 待确认 {open} 条结论 · 未调查 {untouched} 个维度',
      missingHeading: '- **还缺**：',
      missingNone: '- **还缺**：无（在当前证据边界内已完整）',
      nextGrade: '- **到 {grade} 级还差 {points} 分**：{hint}',
      maxGrade: '- **已是最高档**：继续补强证据即可，不要为了分数重复登记来源。',
      gaps: {
        no_sources: '还没有登记任何来源',
        no_claims: '还没有登记任何结论',
        identity_unverified: '主体尚未核验',
        identity_corroborated: '主体仅多源交叉核验，缺官方登记页',
        required_dimension_open: '必需维度「{dimension}」未核验',
        claims_unsourced: '{count} 条高影响结论没有来源',
        claims_without_action: '{count} 条结论缺下一步动作',
        claims_open: '{count} 条结论待确认',
        contradictions: '{count} 条结论存在矛盾',
        sources_stale: '{count} 个来源超过 180 天',
        sources_single_host: '来源集中在单一域名，独立性不足',
        risk_untouched: '风险维度尚未调查',
        questions_missing: '还没有面试问题',
      },
    },
    decisionBasis: {
      supportHeading: '**支撑这个判断的证据**',
      blockerHeading: '**阻止判断升级的事项**',
      flipHeading: '**什么证据会改变判断**',
      supportIdentity: '- 主体已核验：{entity}（{registration}），注册地 {region}',
      supportCorroborated: '- 主体已多源交叉核验：{entity}（{hosts} 个独立来源），但未取得官方登记页',
      supportVerified: '- {dimension}：{text}',
      blockerIdentity: '- 主体未核验（当前 {tier}）',
      blockerOpen: '- {count} 条高影响结论待确认，其中阻断级 {blocking} 条',
      blockerContradiction: '- {count} 条结论互相矛盾，需先裁决',
      blockerDimension: '- 必需维度「{dimension}」没有已核验结论',
      flipIdentity: '- 若取得官方登记页（信用代码 {registration}），主体可升为已核验',
      flipDimension: '- 若「{dimension}」得到已核验结论，将消除一条阻断',
      flipContradiction: '- 若冲突裁决支持现有结论，可继续；若被推翻，判断应转向 STOP',
      flipProceed: '- 若所有待确认结论转为已核验，判断将变为 PROCEED',
      flipKeep: '- 若已核验来源被撤回或出现新的阻断级矛盾，判断应回到 VERIFY 或 STOP',
      none: '- 暂无（当前没有可执行的反证路径）',
    },
    evidenceQuality: {
      summary: '- 来源 {sources} 个：官方 {e3} / 独立 {e2} / 单方 {e1} / 无证据 {e0}；独立域名 {hosts} 个；采集时间 {oldest}–{latest}；超过 180 天 {stale} 个',
      citationLine: '- 被结论引用 {cited} 个；未被引用 {orphan} 个',
      claimLine: '- 单来源结论 {single} 条；无来源的高影响结论 {unsourced} 条；缺下一步 {noAction} 条',
      dimensionLine: '- 已核验维度 {verifiedDims}/11；未调查 {untouched} 个',
      singleSourceHeading: '**单来源结论（需要交叉核对）**',
      singleSourceItem: '- {claimId}：{text}（来源：{source}）',
      none: '- 暂无明显证据质量问题',
    },
    unknowns: {
      untouchedLine: '- 未调查维度（{count}）：{dimensions}',
      claimHeading: '- **明确标为未知/待核验的结论**：',
      claimItem: '  - [{dimension}] {text} — 下一步：{action}',
      none: '- 当前没有显式未知项；注意「未找到证据 ≠ 不存在」',
    },
    nextActions: {
      item: '{index}. [{severity}] {action}',
      why: ' — {why}',
      none: '- 当前没有待办；可以导出报告或开始下一轮。',
    },
    audit: {
      heading: '## 证据审计',
      scoreLine: '**{score}/100 · {grade} 级** — 阻断 {blocking} / 重要 {material} / 提示 {info}',
      clean: '- 未发现证据完整性问题。',
      issueLine: '- [{severity}] {message}',
      fixLine: '  - 修复：{fix}',
      severity: { blocking: '阻断', material: '重要', info: '提示' },
      codes: {
        identity_unverified: {
          message: '主体尚未核验，决策无法离开 VERIFY。',
          fix: '补官方登记页，或两个独立来源后调用 scout_verify_identity。',
        },
        identity_corroborated: {
          message: '主体仅多源交叉核验，缺少官方登记页。',
          fix: '签约/开票前取得营业执照或官方登记页。',
        },
        required_dimension_open: {
          message: '必需维度「{dimension}」没有已核验结论。',
          fix: '先补「{dimension}」并核验。',
        },
        contradiction: {
          message: '结论 {claimId} 存在矛盾。',
          fix: '用更强来源裁决冲突并重记结论。',
        },
        claim_unsourced: {
          message: '结论 {claimId} 没有来源。',
          fix: '挂接已登记来源，或降级为「未知 / 待核验」。',
        },
        claim_single_source: {
          message: '结论 {claimId} 只有单一来源。',
          fix: '补一个独立来源后再视为已核验。',
        },
        claim_without_action: {
          message: '结论 {claimId} 缺少下一步动作。',
          fix: '补最小下一步动作。',
        },
        stale_source: {
          message: '{count} 个来源超过 180 天。',
          fix: '重新采集，或标注证据日期。',
        },
        orphan_source: {
          message: '{count} 个来源未被任何结论引用。',
          fix: '在结论中引用，或删除以免台账失真。',
        },
        untouched_dimension: {
          message: '维度「{dimension}」尚未调查。',
          fix: '补至少一条结论，或记录为何不在范围内。',
        },
        no_sources: {
          message: '还没有登记任何来源。',
          fix: '先用 scout_search / scout_ingest / scout_add_source 登记来源。',
        },
        no_claims: {
          message: '还没有登记任何结论。',
          fix: '用 scout_add_claim 或 scout_ingest 添加结论。',
        },
      },
    },
    eventTypes: {
      case_started: '创建案例',
      source_added: '登记来源',
      source_updated: '升级来源',
      claim_added: '登记结论',
      identity_verified: '核验主体',
      claim_verified: '核验结论',
      case_exported: '导出案例',
      case_imported: '导入案例',
      case_rehydrated: '冷启动回填',
    },
    themes: { business: '业务与产品', capital: '资本与融资', organization: '组织与团队' },
    openSubheads: {
      interview: '### 只能面试确认',
      external: '### 还能通过公开渠道再核实',
      conflict: '### 说法冲突（需要裁决）',
    },
    labels: { ask: '要问', nextStep: '下一步', advice: '建议', tier: '核验等级', means: '这意味着', identityEvidence: '主体核验字段来源' },
    tier: {
      verified: '已核验：有官方/权威来源支撑统一社会信用代码，可直接引用。',
      corroborated: '已交叉核验：多个独立来源（工商聚合、应用商店等）在信用代码与法人上一致；尚未取得官方登记页，签约前仍需看营业执照。',
      unverified: '未核验：尚无足够来源确认主体。',
      meansVerified: '可以直接按该主体做后续判断。',
      meansOther: '可以按该主体继续尽调与判断，但把它视为“未拿到官方盖章的事实”，关键动作（签约、背调、开票）前需复核。',
    },
    confirmedItem: '- {text}\n  - {status} · {level} · {sources}{captured}',
    captured: '（采集于 {date}）',
    openInterviewLine: '{status} · {level} · {ask}：{question}',
    openExternalLine: '{status} · {level} · {next}：{action}',
    riskLine: '- {text}（{status} · {level}）\n  - {advice}：{action}',
    gapLine: {
      why: '- **为什么现在还是「{decision}」**：{sentence}',
      toProceed: '- **补齐后可以进入「可以推进」**：',
      minActions: '- **最小行动清单**：',
      identityItem: '主体：取得官方登记页/营业执照（或明确接受“多源交叉核验”的残余风险）',
    },
    decisionSentences: {
      proceed: '关键结论都有来源支撑，可以进入下一轮，并在现场继续核验。',
      identity: '公司主体还没有核验，现在还不能决定是否推进。',
      corroborated: '公司主体已多源交叉核验，但还没拿到官方登记证据，仍有 {open} 项关键结论未确认，现在还不能决定是否推进。',
      unresolved: '仍有 {open} 项影响判断的结论未确认，现在还不能决定是否推进。',
      stop: '存在互相矛盾的关键事实，先解决冲突再决定。',
    },
    questionThemes: {
      role: '岗位与团队',
      capital: '资本与现金',
      product: '产品与市场',
      process: '流程与待遇',
      general: '通用',
    },
    questionKeywords: {
      role: ['岗位', '在招', '汇报', '授权', '编制', '团队', '离职', '组织'],
      capital: ['融资', '轮次', '金额', '现金', '股东', '股权'],
      product: ['产品', '收入', '竞品', '市场', '差异化', '增长'],
      process: ['面试', '英语', '薪资', '流程', '办公', '通勤'],
    },
    tableHeaders: {
      item: '项目',
      value: '内容',
      id: '编号',
      source: '来源',
      type: '类型',
      level: '可信度',
      capturedAt: '采集日期',
      summary: '结论摘要',
      stage: '阶段/证据',
      impact: '影响',
      next: '下一步',
      code: '代码',
      label: '面向读者的说法',
      meaning: '含义',
      confidence: '置信说明',
      history: '修订',
      host: '域名',
      citations: '引用',
    },
    coverage: {
      untouched: '未调查',
      openOnly: '仅 {open} 条待确认线索',
      verified: '{verified} 条已核实',
      withOpen: '{verified} 条已核实，{open} 条待确认',
    },
    sourceTypes: {
      company_registry: '工商登记',
      regulator: '政府/监管',
      official_filing: '官方文件',
      company_official: '公司官方',
      job_posting: '招聘平台',
      independent_media: '独立媒体',
      public_database: '公开数据库',
      user_provided: '用户提供',
      user_provided_historical_report: '用户历史材料',
      other: '其他',
    },
    levelLabels: {
      E3: '官方/权威来源',
      E2: '独立来源',
      E1: '单方说法',
      E0: '未找到证据',
    },
    levelMeanings: {
      E3: '政府登记、监管、官方文件；可直接引用',
      E2: '独立媒体、公开数据库、招聘平台；可交叉核对',
      E1: '公司自述、招聘信息、匿名评价、用户提供',
      E0: '没找到证据，不等于不存在',
    },
    statusMeanings: {
      verified: '多来源一致',
      reported: '单一来源转述，未交叉',
      inferred: '由事实推出，不是直接证据',
      contradicted: '两个来源口径不一致',
      unknown: '没查到，需要补',
      needs_verification: '有线索但未核实',
    },
    empty: {
      noVerified: '- 暂无已核实的事实',
      noOpen: '- 暂无待确认事项',
      noRisks: '- 暂无已识别风险',
      noQuestions: '- 暂无面试问题',
    },
  },
  claim: {
    line: '- **{status} / {evidenceLevel} / {impact}** {text}（维度：{dimension}；来源：{sourceIds}；置信说明：{confidenceNote}；下一步：{nextAction}{history}）',
    noSourceIds: '无来源',
    history: '；历史修订：{count}',
    checklistLine: '- [{impact}] {claimId}: {text} → 下一步：{nextAction}',
  },
  empty: {
    noSources: '- 暂无来源',
    noClaims: '- 暂无结论',
    noSupportingEvidence: '- 暂无已核验的支持证据',
    noUnresolvedRisks: '- 暂无阻断级或重要待核验风险',
    noRoleHypotheses: '- 岗位真实性、汇报关系和授权边界尚未建模',
    noChecklistItems: '- 无待核验的阻断级或重要事项',
  },
  coverage: {
    entry: '- {dimension}（{label}）：已核验 {verified} / 待核验 {open} / 未调查：{untouched}',
    identityEntry: '- {dimension}（{label}）：已核验 {verified} / 待核验 {open} / 未调查：{untouched}；主体核验：{identity}',
    untouchedLine: '未调查维度（{count}）：{dimensions}',
    yes: '是',
    no: '否',
    none: '无',
    separator: '、',
  },
  decisions: {
    PROCEED: '继续推进',
    VERIFY: '继续核验',
    STOP: '停止',
  },
  decisionReasons: {
    identity: '公司主体仍未核验，不能直接推进。',
    identityCorroborated: '公司主体已完成多源交叉核验（E2），但仍未取得 E3 官方登记证据，且尚有未核验结论，不能直接推进。',
    identityCorroboratedClear: '公司主体已完成多源交叉核验（E2），但尚未取得 E3 官方登记证据，不能直接推进。',
    unresolved: '仍有阻断级或重要结论未完成核验，不能直接推进。',
    missingDimension: '缺少已核验的必需维度：{dimension}。',
    proceed: '当前关键结论均有来源支撑，建议进入下一轮并继续现场核验。',
    blockingContradiction: '存在相互矛盾的关键事实，需先解决冲突。',
  },
  statuses: {
    verified: '已核验',
    reported: '转述',
    inferred: '推断',
    contradicted: '矛盾',
    unknown: '未知',
    needs_verification: '待核验',
  },
  evidenceLevels: {
    E0: 'E0（无证据）',
    E1: 'E1（单方陈述）',
    E2: 'E2（独立来源）',
    E3: 'E3（权威来源）',
  },
  impacts: {
    blocking: '阻断级',
    material: '重要',
    informational: '参考',
  },
  dimensions: {
    identity: '主体身份',
    role_existence: '岗位真实性',
    reporting_line: '汇报关系',
    mandate: '授权与职责',
    company_and_founder: '公司与创始人',
    product_and_technology: '产品与技术',
    market_and_competition: '市场与竞争',
    financing_and_commercialization: '融资与商业化',
    organization_and_hr: '组织与人力',
    risk: '风险',
    role_fit: '岗位匹配度',
  },
  questions: {
    identity: '公司主体的法定名称、注册号与注册地是什么？如何与品牌对应？',
    role_existence: '该岗位当前是否真实在招？招聘状态与到岗时间如何？',
    reporting_line: '该岗位直接向谁汇报？虚线/实线如何划分？',
    mandate: '该岗位在哪些事项上拥有最终决定权？团队与预算规模如何？',
    company_and_founder: '创始团队背景与股权结构如何？关键决策人是谁？',
    product_and_technology: '核心产品当前处于什么阶段？技术壁垒与依赖是什么？',
    market_and_competition: '目标市场与主要竞争对手是谁？差异化优势如何维持？',
    financing_and_commercialization: '当前融资轮次、现金储备与商业化进展如何？',
    organization_and_hr: '当前组织规模、关键岗位空缺与离职率如何？',
    risk: '已知的合规、诉讼或经营风险有哪些？处置进展如何？',
    role_fit: '该岗位的成功标准是什么？与我的经验差距在哪里？',
  },
  defaults: {
    decisionObjective: '判断是否值得进入下一轮，并准备面试反问',
    fitQuestion: '该岗位是否拥有足够的业务授权，值得继续推进？',
    initialDecisionReason: '公司主体仍未核验，不能直接推进。',
    interviewQuestions: [
      '这个岗位在前三个月最重要的业务结果是什么？',
      '该岗位直接向谁汇报，在哪些事项上拥有最终决定权？',
      '现有团队、预算和外部供应商资源分别是什么？',
      '当前最影响业务增长的组织问题是什么？',
      '六个月后，哪些可观察结果代表这个岗位取得成功？',
    ],
  },
  ingest: {
    autoConfidenceNote: '由采集项自动登记，来源 {sourceId}',
    autoNextAction: '核验该主张并补充独立来源',
  },
  nextActions: {
    verifyIdentity: '核验公司主体（补充 E3 官方来源，或两家独立工商源交叉验证）',
    collectSources: '用 scout_search / scout_ingest 登记第一批来源',
    missingDimension: '补齐必需维度：{dimension}',
    conclude: '整理报告并准备进入下一轮',
  },
  comparison: {
    title: '# 公司/岗位对比（{count} 个案例）',
    overviewHeading: '## 总览',
    summary: '- **{title}**：决策 **{decision}**；主体{identity}；主张 {claimCount} 条{countsSuffix}',
    countsSuffix: '（{counts}）',
    identityVerified: '已核验',
    identityCorroborated: '已交叉核验',
    identityUnverified: '待核验',
    decisionTableHeading: '## 决策与主体核验对比',
    tableHeader: '| 案例 | 决策 | 主体核验 | 主张数 |',
    tableSeparator: '|---|---|---|---|',
    tableRow: '| {title} | {decision} | {identity} | {claimCount} |',
    verifiedMark: '✅ 已核验',
    unverifiedMark: '⚠️ 待核验',
    detailHeading: '## 各案例详情',
    detailTitle: '### {title}（{caseId}）',
    verifiedHeading: '**关键已核验结论**：',
    openHeading: '**待核验风险/未知项**：',
    noVerified: '- 暂无已核验结论',
    noOpen: '- 无',
    openItem: '- [{impact}] {text} → {nextAction}',
    questionsHeading: '## 面试问题（合并去重，前 12 条）',
    completenessHeading: '## 完整度与覆盖度对比',
    completenessTableHeader: '| 案例 | 完整度 | 等级 | 已核验/待确认 | 未调查维度 | 主要缺口 |',
    completenessTableSeparator: '|---|---|---|---|---|---|',
    completenessRow: '| {title} | {score}/100 | {grade} | {verified}/{open} | {untouched} | {gap} |',
    coverageHeading: '## 调查覆盖度矩阵（已核验/待确认）',
    coverageTableHeader: '| 维度 | {cases} |',
    coverageTableSeparator: '|---|{separators}|',
    coverageRow: '| {dimension} | {cells} |',
    topGap: '缺：{gap}',
    noGap: '无',
    disclaimer: '> 对比只呈现各案例证据边界内的状态，不替代法律、投资或医疗意见；关键差异请以原始来源人工复核。',
  },
  reportDisclaimer: '> 本报告只表达当前证据边界内的判断，不替代法律、投资或医疗意见。',
}

const EN: ScoutStrings = {
  language: 'en',
  header: {
    decision: '- Decision: **{decision}**',
    reason: '- Reason: {reason}',
    objective: '- Objective: {objective}',
    evidenceSummary: '- Evidence summary: {summary}',
  },
  headings: {
    supportingEvidence: '## Key supporting evidence (up to 3)',
    unresolvedRisks: '## Blocking or unresolved risks (up to 3)',
    roleHypotheses: '## Role task and authority hypotheses',
    verificationChecklist: '## Verification checklist',
    claimLedger: '## Claim ledger',
    sources: '## Sources',
    coverage: '## Coverage',
    identity: '## Verified subject',
    interviewQuestions: '## Interview questions',
  },
  identity: {
    legalEntity: '- Legal entity: {value}',
    registrationNumber: '- Unified social credit identifier: {value}',
    region: '- Registered region: {value}',
    representative: '- Legal representative: {value}',
    brandRelationship: '- Brand relationship: {value}',
    tier: '- Verification tier: {value}',
    tiers: {
      verified: 'verified (E3 authoritative source backs the registration number)',
      corroborated: 'corroborated (E2, multiple independent sources agree; not an official registry check)',
      needs_verification: 'not verified',
    },
    fieldLabels: {
      legalEntity: 'Legal entity',
      registrationNumber: 'Unified social credit identifier',
      registeredRegion: 'Registered region',
      legalRepresentative: 'Legal representative',
      brandRelationship: 'Brand relationship',
    },
    evidence: '- Evidence sources: {value}',
    fieldEvidence: '- {field} evidence: {value}',
    unknown: 'unknown',
  },
  report: {
    meta: {
      role: 'Role',
      location: 'Location',
      evidenceAsOf: 'Evidence as of',
      decision: 'Decision',
      objective: 'Objective',
      unknownLocation: 'unspecified',
      caseId: 'Case',
      reportVersion: 'Report version',
      completeness: 'Completeness',
      evidenceBasis: 'Evidence basis',
    },
    readingGuide: '> Reading order: 30-second verdict -> subject -> confirmed facts -> open items -> risks -> interview questions -> appendices (evidence ledger)',
    confidenceLegend: '> Confidence: verified=multiple sources agree; reported=single source; inferred=derived; unknown=not found; no-evidence-found does not mean absent',
    quick: {
      heading: '## 30-second verdict',
      entity: 'Subject: {entity} ({registrationNumber}), {region}, legal representative {representative} - verified.',
      entityUnverified: 'Subject: {entity} - not verified yet.',
      business: 'Business: {text} (verified)',
      businessUnknown: 'Business: public sources do not support a verifiable product description.',
      capital: 'Capital: {text}{suffix}',
      capitalSuffix: '; {count} more funding or registration leads.',
      capitalUnknown: 'Capital: no public funding information found.',
      confirmHeading: '**Top 3 things to confirm first**',
      confirmIdentity: 'Obtain an official registration record (business licence or registry filing) and confirm the contracting entity and credit code',
      confirmRole: 'Confirm the role is open, who it reports to, and how much authority it carries (interview only)',
      confirmRisk: 'Verify the single-source reputation and interview-process claims (not decision-blocking, but expectation-setting)',
    },
    sections: {
      identity: '## 1. The company and its legal subject (confirmed)',
      confirmed: '## 2. Confirmed facts (stage: safe to use)',
      open: '## 3. Leads and open items (stage: do not treat as facts yet)',
      risk: '## 4. Risks and red flags (stage: identified)',
      interview: '## 5. Interview questions (by theme, up to 12)',
      gap: '## 6. What still stands between you and the next step',
      completeness: '## Report completeness',
      decisionBasis: '## 7. Decision basis (why this verdict)',
      evidenceQuality: '## 8. Evidence quality (what this report rests on)',
      unknowns: '## 9. Unknowns (stated, not omitted)',
      nextActions: '## 10. Next actions (ranked)',
      appendixSources: '## Appendix A - Sources',
      appendixLedger: '## Appendix B - Claim ledger (technical audit trail)',
      appendixCoverage: '## Appendix C - Investigation coverage',
      appendixGlossary: '## Appendix D - Glossary',
      appendixTimeline: '## Appendix E - Event timeline',
    },
    completeness: {
      scoreLine: '**{score}/100 · grade {grade}** - {label}',
      gradeLabels: {
        A: 'A - decision-grade complete',
        B: 'B - actionable, a few gaps remain',
        C: 'C - direction set, evidence insufficient',
        D: 'D - skeleton only',
      },
      evidenceLine: '- Evidence base: {sources} source(s) (official {e3} / independent {e2} / single-party {e1} / no evidence {e0}) · {hosts} independent host(s) · {verified} verified / {open} open claim(s) · {untouched} untouched dimension(s)',
      missingHeading: '- **Still missing**: ',
      missingNone: '- **Still missing**: nothing (complete within the current evidence boundary)',
      nextGrade: '- **{points} point(s) to grade {grade}**: {hint}',
      maxGrade: '- **Already at the top grade**: strengthen evidence; do not re-register sources to game the score.',
      gaps: {
        no_sources: 'no sources registered yet',
        no_claims: 'no claims registered yet',
        identity_unverified: 'the legal subject is not verified',
        identity_corroborated: 'the subject is only corroborated; no official registry page',
        required_dimension_open: 'required dimension "{dimension}" is not verified',
        claims_unsourced: '{count} decision-relevant claim(s) have no source',
        claims_without_action: '{count} claim(s) have no next action',
        claims_open: '{count} claim(s) remain open',
        contradictions: '{count} claim(s) are contradicted',
        sources_stale: '{count} source(s) are older than 180 days',
        sources_single_host: 'sources concentrate on one host; independence is weak',
        risk_untouched: 'the risk dimension is untouched',
        questions_missing: 'no interview questions yet',
      },
    },
    decisionBasis: {
      supportHeading: '**Evidence supporting this verdict**',
      blockerHeading: '**What blocks an upgrade**',
      flipHeading: '**What evidence would change the verdict**',
      supportIdentity: '- Subject verified: {entity} ({registration}), registered in {region}',
      supportCorroborated: '- Subject corroborated: {entity} ({hosts} independent host(s)), but no official registry page',
      supportVerified: '- {dimension}: {text}',
      blockerIdentity: '- Subject unverified (currently {tier})',
      blockerOpen: '- {count} decision-relevant claim(s) remain open, {blocking} of them blocking',
      blockerContradiction: '- {count} claim(s) contradict each other; rule on them first',
      blockerDimension: '- Required dimension "{dimension}" has no verified claim',
      flipIdentity: '- An official registry page for credit code {registration} would verify the subject',
      flipDimension: '- A verified claim for "{dimension}" would remove one blocker',
      flipContradiction: '- If the conflict resolves in favour of the current claim, continue; if overturned, the verdict should move to STOP',
      flipProceed: '- If every open claim becomes verified, the verdict becomes PROCEED',
      flipKeep: '- If a verified source is retracted or a new blocking contradiction appears, the verdict should return to VERIFY or STOP',
      none: '- None yet (no executable falsification path in the current evidence)',
    },
    evidenceQuality: {
      summary: '- {sources} source(s): official {e3} / independent {e2} / single-party {e1} / no evidence {e0}; {hosts} independent host(s); captured {oldest}-{latest}; {stale} older than 180 days',
      citationLine: '- Cited by a claim: {cited}; uncited: {orphan}',
      claimLine: '- Single-source claims: {single}; unsourced decision-relevant claims: {unsourced}; missing next action: {noAction}',
      dimensionLine: '- Verified dimensions: {verifiedDims}/11; untouched: {untouched}',
      singleSourceHeading: '**Single-source claims (cross-check these)**',
      singleSourceItem: '- {claimId}: {text} (source: {source})',
      none: '- No obvious evidence-quality problem',
    },
    unknowns: {
      untouchedLine: '- Untouched dimensions ({count}): {dimensions}',
      claimHeading: '- **Claims explicitly marked unknown / needs verification**:',
      claimItem: '  - [{dimension}] {text} - next: {action}',
      none: '- No explicit unknowns; remember that "no evidence found" is not "does not exist"',
    },
    nextActions: {
      item: '{index}. [{severity}] {action}',
      why: ' - {why}',
      none: '- Nothing pending; export the dossier or start the next round.',
    },
    audit: {
      heading: '## Evidence audit',
      scoreLine: '**{score}/100 · grade {grade}** - blocking {blocking} / material {material} / info {info}',
      clean: '- No evidence-completeness problems found.',
      issueLine: '- [{severity}] {message}',
      fixLine: '  - Fix: {fix}',
      severity: { blocking: 'blocking', material: 'material', info: 'info' },
      codes: {
        identity_unverified: {
          message: 'The legal subject is unverified, so the verdict cannot leave VERIFY.',
          fix: 'Add an official registry page, or two independent sources, then call scout_verify_identity.',
        },
        identity_corroborated: {
          message: 'The subject is corroborated but has no official registry page.',
          fix: 'Obtain the business licence or official registry page before signing or invoicing.',
        },
        required_dimension_open: {
          message: 'Required dimension "{dimension}" has no verified claim.',
          fix: 'Add and verify a "{dimension}" claim first.',
        },
        contradiction: {
          message: 'Claim {claimId} is contradicted.',
          fix: 'Resolve the conflict with a stronger source and re-record the claim.',
        },
        claim_unsourced: {
          message: 'Claim {claimId} has no source.',
          fix: 'Attach a registered source or downgrade it to unknown / needs-verification.',
        },
        claim_single_source: {
          message: 'Claim {claimId} rests on a single source.',
          fix: 'Add an independent source before treating it as verified.',
        },
        claim_without_action: {
          message: 'Claim {claimId} has no next action.',
          fix: 'Record the smallest next action.',
        },
        stale_source: {
          message: '{count} source(s) are older than 180 days.',
          fix: 'Re-capture them, or state the evidence date.',
        },
        orphan_source: {
          message: '{count} source(s) are not cited by any claim.',
          fix: 'Cite them from a claim or remove them so the ledger stays honest.',
        },
        untouched_dimension: {
          message: 'Dimension "{dimension}" is untouched.',
          fix: 'Add at least one claim, or record why it is out of scope.',
        },
        no_sources: {
          message: 'No sources are registered.',
          fix: 'Register a source with scout_search / scout_ingest / scout_add_source.',
        },
        no_claims: {
          message: 'No claims are registered.',
          fix: 'Add claims with scout_add_claim or scout_ingest.',
        },
      },
    },
    eventTypes: {
      case_started: 'case started',
      source_added: 'source added',
      source_updated: 'source upgraded',
      claim_added: 'claim added',
      identity_verified: 'identity verified',
      claim_verified: 'claim verified',
      case_exported: 'case exported',
      case_imported: 'case imported',
      case_rehydrated: 'case rehydrated',
    },
    themes: { business: 'Business and product', capital: 'Capital and funding', organization: 'Organization and team' },
    openSubheads: {
      interview: '### Interview-only',
      external: '### Still publicly checkable',
      conflict: '### Conflicting accounts (needs a ruling)',
    },
    labels: { ask: 'ask', nextStep: 'next step', advice: 'suggested action', tier: 'Verification tier', means: 'What this means', identityEvidence: 'Identity field provenance' },
    tier: {
      verified: 'Verified: an authoritative source backs the credit code; safe to quote.',
      corroborated: 'Corroborated: several independent sources agree on the credit code and legal representative; no official registry page yet, so check the business licence before signing.',
      unverified: 'Not verified: not enough sources confirm the subject yet.',
      meansVerified: 'You can make decisions on this subject.',
      meansOther: 'Continue diligence and judgement on this subject, but treat it as "not officially stamped"; re-check before signing, reference checks, or invoicing.',
    },
    confirmedItem: '- {text}\n  - {status} · {level} · {sources}{captured}',
    captured: ' (captured {date})',
    openInterviewLine: '{status} · {level} · {ask}: {question}',
    openExternalLine: '{status} · {level} · {next}: {action}',
    riskLine: '- {text} ({status} · {level})\n  - {advice}: {action}',
    gapLine: {
      why: '- **Why the verdict is still "{decision}"**: {sentence}',
      toProceed: '- **What would move it to "proceed"**:',
      minActions: '- **Smallest action list**:',
      identityItem: 'Subject: obtain the official registry page or business licence (or explicitly accept the residual risk of multi-source corroboration)',
    },
    decisionSentences: {
      proceed: 'Key claims are sourced; proceed to the next round and keep verifying on site.',
      identity: 'The legal subject is not verified yet, so the decision cannot be made.',
      corroborated: 'The legal subject is corroborated by multiple sources, but no official registry evidence exists yet and {open} decision-relevant claims remain open.',
      unresolved: '{open} decision-relevant claims remain open, so the decision cannot be made.',
      stop: 'Key facts contradict each other; resolve the conflict first.',
    },
    questionThemes: {
      role: 'Role and team',
      capital: 'Capital and cash',
      product: 'Product and market',
      process: 'Process and compensation',
      general: 'General',
    },
    questionKeywords: {
      role: ['role', 'open', 'report', 'authority', 'headcount', 'team', 'attrition', 'organization'],
      capital: ['funding', 'round', 'amount', 'runway', 'cash', 'shareholder', 'equity'],
      product: ['product', 'revenue', 'competitor', 'market', 'differentiation', 'growth'],
      process: ['interview', 'english', 'salary', 'process', 'office', 'commute'],
    },
    tableHeaders: {
      item: 'Item',
      value: 'Detail',
      id: 'Id',
      source: 'Source',
      type: 'Type',
      level: 'Confidence',
      capturedAt: 'Captured',
      summary: 'Claim',
      stage: 'Stage/evidence',
      impact: 'Impact',
      next: 'Next step',
      code: 'Code',
      label: 'Reader-facing label',
      meaning: 'Meaning',
      confidence: 'Confidence note',
      history: 'Revisions',
      host: 'Host',
      citations: 'Citations',
    },
    coverage: {
      untouched: 'not investigated',
      openOnly: 'only {open} open lead(s)',
      verified: '{verified} verified',
      withOpen: '{verified} verified, {open} open',
    },
    sourceTypes: {
      company_registry: 'Registry',
      regulator: 'Government/regulator',
      official_filing: 'Official filing',
      company_official: 'Company official',
      job_posting: 'Job platform',
      independent_media: 'Independent media',
      public_database: 'Public database',
      user_provided: 'User provided',
      user_provided_historical_report: 'User history',
      other: 'Other',
    },
    levelLabels: {
      E3: 'Official/authoritative',
      E2: 'Independent source',
      E1: 'Single-party account',
      E0: 'No evidence found',
    },
    levelMeanings: {
      E3: 'Registry, regulator, or official document; safe to quote',
      E2: 'Independent media, public database, job platform; cross-checkable',
      E1: 'Company self-description, job posting, anonymous review, user-provided',
      E0: 'Nothing found; absence of evidence is not evidence of absence',
    },
    statusMeanings: {
      verified: 'multiple sources agree',
      reported: 'single source, not cross-checked',
      inferred: 'derived from facts, not direct evidence',
      contradicted: 'sources disagree',
      unknown: 'not found yet',
      needs_verification: 'lead exists but unverified',
    },
    empty: {
      noVerified: '- No confirmed facts yet',
      noOpen: '- No open items',
      noRisks: '- No identified risks yet',
      noQuestions: '- No interview questions yet',
    },
  },
  claim: {
    line: '- **{status} / {evidenceLevel} / {impact}** {text} (dimension: {dimension}; sources: {sourceIds}; confidence: {confidenceNote}; next action: {nextAction}{history})',
    noSourceIds: 'no source',
    history: '; revisions: {count}',
    checklistLine: '- [{impact}] {claimId}: {text} → next action: {nextAction}',
  },
  empty: {
    noSources: '- No sources yet',
    noClaims: '- No claims yet',
    noSupportingEvidence: '- No verified supporting evidence yet',
    noUnresolvedRisks: '- No blocking or material claims awaiting verification',
    noRoleHypotheses: '- Role existence, reporting line, and authority boundary are not modelled yet',
    noChecklistItems: '- No blocking or material items awaiting verification',
  },
  coverage: {
    entry: '- {dimension} ({label}): verified {verified} / open {open} / untouched: {untouched}',
    identityEntry: '- {dimension} ({label}): verified {verified} / open {open} / untouched: {untouched}; subject: {identity}',
    untouchedLine: 'Untouched dimensions ({count}): {dimensions}',
    yes: 'yes',
    no: 'no',
    none: 'none',
    separator: ', ',
  },
  decisions: {
    PROCEED: 'proceed',
    VERIFY: 'verify',
    STOP: 'stop',
  },
  decisionReasons: {
    identity: 'The company identity is not verified yet, so we cannot proceed.',
    identityCorroborated: 'The company identity is corroborated by multiple independent sources (E2), but no E3 official registry evidence exists yet and some claims remain unverified, so we cannot proceed.',
    identityCorroboratedClear: 'The company identity is corroborated by multiple independent sources (E2), but no E3 official registry evidence exists yet, so we cannot proceed.',
    unresolved: 'Blocking or material claims are still unverified, so we cannot proceed.',
    missingDimension: 'Missing verified required dimension: {dimension}.',
    proceed: 'All key claims are backed by sources; proceed to the next round and keep verifying on site.',
    blockingContradiction: 'Blocking facts contradict each other; resolve the conflict before deciding.',
  },
  statuses: {
    verified: 'verified',
    reported: 'reported',
    inferred: 'inferred',
    contradicted: 'contradicted',
    unknown: 'unknown',
    needs_verification: 'needs verification',
  },
  evidenceLevels: {
    E0: 'E0 (no evidence)',
    E1: 'E1 (single-party account)',
    E2: 'E2 (independent source)',
    E3: 'E3 (authoritative source)',
  },
  impacts: {
    blocking: 'blocking',
    material: 'material',
    informational: 'informational',
  },
  dimensions: {
    identity: 'Company identity',
    role_existence: 'Role existence',
    reporting_line: 'Reporting line',
    mandate: 'Mandate and authority',
    company_and_founder: 'Company and founder',
    product_and_technology: 'Product and technology',
    market_and_competition: 'Market and competition',
    financing_and_commercialization: 'Financing and commercialization',
    organization_and_hr: 'Organization and HR',
    risk: 'Risk',
    role_fit: 'Role fit',
  },
  questions: {
    identity: 'What are the legal name, registration number, and registered region of the entity behind the brand?',
    role_existence: 'Is this role actually open right now, and what are the hiring status and start date?',
    reporting_line: 'Who does this role report to, and how are the solid and dotted lines split?',
    mandate: 'Which decisions does this role own, and what are the team and budget sizes?',
    company_and_founder: 'What is the founding team background and cap table, and who makes the key decisions?',
    product_and_technology: 'What stage is the core product at, and what are its technical moat and dependencies?',
    market_and_competition: 'Who are the main competitors in the target market, and how is the differentiation maintained?',
    financing_and_commercialization: 'What are the current funding round, cash runway, and commercialization progress?',
    organization_and_hr: 'What are the current headcount, key open roles, and attrition rate?',
    risk: 'What known compliance, litigation, or operational risks exist, and how are they being handled?',
    role_fit: 'What does success look like in this role, and where does my experience fall short?',
  },
  defaults: {
    decisionObjective: 'Decide whether this role is worth pursuing, and prepare questions to ask.',
    fitQuestion: 'Does this role carry enough business authority to be worth pursuing?',
    initialDecisionReason: 'The company identity is not verified yet, so we cannot proceed.',
    interviewQuestions: [
      'What business outcomes matter most in this role in the first three months?',
      'Who does this role report to, and which decisions does it own?',
      'What team, budget, and external vendor resources are in place today?',
      'What organizational problem most constrains business growth right now?',
      'What observable results would mean this role succeeded six months from now?',
    ],
  },
  ingest: {
    autoConfidenceNote: 'Auto-registered from an ingested item; source {sourceId}',
    autoNextAction: 'Verify this claim and add an independent source',
  },
  nextActions: {
    verifyIdentity: 'Verify the company identity (add an E3 official source, or cross-check two independent registries)',
    collectSources: 'Register the first sources with scout_search / scout_ingest',
    missingDimension: 'Cover the required dimension: {dimension}',
    conclude: 'Wrap up the report and prepare for the next round',
  },
  comparison: {
    title: '# Company / role comparison ({count} cases)',
    overviewHeading: '## Overview',
    summary: '- **{title}**: decision **{decision}**; identity {identity}; claims: {claimCount}{countsSuffix}',
    countsSuffix: ' ({counts})',
    identityVerified: 'verified',
    identityCorroborated: 'corroborated',
    identityUnverified: 'unverified',
    decisionTableHeading: '## Decision and identity comparison',
    tableHeader: '| Case | Decision | Identity | Claims |',
    tableSeparator: '|---|---|---|---|',
    tableRow: '| {title} | {decision} | {identity} | {claimCount} |',
    verifiedMark: '✅ verified',
    unverifiedMark: '⚠️ unverified',
    detailHeading: '## Case details',
    detailTitle: '### {title} ({caseId})',
    verifiedHeading: '**Key verified claims**:',
    openHeading: '**Unresolved risks / unknowns**:',
    noVerified: '- No verified claims yet',
    noOpen: '- None',
    openItem: '- [{impact}] {text} → {nextAction}',
    questionsHeading: '## Interview questions (merged and deduplicated, first 12)',
    completenessHeading: '## Completeness and coverage comparison',
    completenessTableHeader: '| Case | Completeness | Grade | Verified/Open | Untouched | Top gap |',
    completenessTableSeparator: '|---|---|---|---|---|---|',
    completenessRow: '| {title} | {score}/100 | {grade} | {verified}/{open} | {untouched} | {gap} |',
    coverageHeading: '## Coverage matrix (verified/open)',
    coverageTableHeader: '| Dimension | {cases} |',
    coverageTableSeparator: '|---|{separators}|',
    coverageRow: '| {dimension} | {cells} |',
    topGap: 'missing: {gap}',
    noGap: 'none',
    disclaimer: '> This comparison only reports the status inside each case evidence boundary; it does not replace legal, investment, or medical advice. Verify key differences against the original sources.',
  },
  reportDisclaimer: '> This report only states judgements within the current evidence boundary; it does not replace legal, investment, or medical advice.',
}

const TABLES: Record<ScoutLanguage, ScoutStrings> = {
  'zh-CN': ZH_CN,
  en: EN,
}

/** Look up the string table for a language; an unknown or missing language falls back to `zh-CN`. */
export function scoutStrings(lang: ScoutLanguage | undefined): ScoutStrings {
  return TABLES[normalizeScoutLanguage(lang)]
}

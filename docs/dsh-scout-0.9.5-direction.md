# dsh-scout 0.9.5 方向设计：从「可读报告」到「可审计的完整档案」

状态：已实现，待发布  
基线：0.9.4（`39f4391` 之后的 main）  
目标版本：0.9.5  
日期：2026-12-14

## 1. 为什么现在必须做 0.9.5

0.9.4 在两类用户路径上同时暴露了问题：

1. **最新 DSH 直接拒绝安装。** 桌面 App 当前运行时是 `dsh 0.3.0-rc.1`，而 0.9.4 的 `engines.dsh` 是 `>=0.1.0-rc.6 <0.3.0-0`。插件管理器在安装阶段就回滚并报：

   ```text
   installation rejected: Plugin dsh-scout@0.9.4 is incompatible with dsh 0.3.0-rc.1:
   requirements {"engines.dsh":">=0.1.0-rc.6 <0.3.0-0"}
   ```

   这不是「功能少一点」，而是**用户装不上**。0.9.5 的第一优先级是恢复可安装、可挂载、可调用。

2. **报告看起来完整，其实没有对完整度负责。** 0.9.4 的阶段式报告已经可读，但它不回答四个决定价值的问题：
   - 这份报告还缺什么？
   - 为什么现在只能是 `VERIFY`，什么证据会改变判断？
   - 现有来源到底支撑到什么程度（官方/独立/单方、独立域名、陈旧来源、单来源结论）？
   - 下一步补哪一条证据最值？

   没有这四件事，报告只是「把已有数据排版得更好看」；有了它们，报告才是一个**可执行、可审计的决策工件**。

## 2. 版本目标（一句话）

> 让 0.9.5 在最新 DSH 上**装得上、跑得通**，并让每一次工具输出都携带**可量化的完整度**、**可解释的决策依据**与**可执行的缺口清单**；全量档案同时提供人读的 `report.md` 与机读的 `report.json`，导出可用 SHA-256 独立校验。

「价值提升 100 倍」在本版本被拆成可验收的五个面：

| 面 | 0.9.4 | 0.9.5 | 验收方式 |
|---|---|---|---|
| 可安装性 | DSH 0.3 拒绝安装 | 0.3.0-rc.1 安装/挂载/调用/导出/冷启动/卸载全通过 | `test:profile` 真实宿主链 |
| 完整度 | 无 | 0-100 分 + A-D 等级 + 缺口列表，每次 mutation 回报 | `tests/completeness.test.mjs` |
| 决策解释 | 只有一句理由 | 支撑 / 阻断 / **会改变判断的证据** | 报告章节断言 |
| 证据质量 | 来源表 | 分层、独立域名、陈旧、孤立、单来源结论 | 报告章节断言 |
| 可移植性 | 五文件 | 六文件 + `report.json` + 每文件 SHA-256 + 总字节 | 验收脚本逐一校验 |

## 3. 修复（Fix）

### F1 · DSH 0.3 兼容性（P0，阻塞安装）

- `engines.dsh`：`>=0.1.0-rc.6 <0.3.0-0` → `>=0.1.0-rc.6 <0.4.0-0`。
- `peerDependencies['@deepseek-ai/dsh-tools']` 同步扩到 `<0.4.0-0`，否则插件管理器仍会按 peer 拒绝。
- 开发依赖升级到 `@deepseek-ai/dsh-tools@0.3.0-rc.1`、`@deepseek-ai/cordis@4.2.0`；`schemastery` 对齐宿主 `~3.20.0`。
- 在 DSH 0.3 的 **root tool registry** 上跑真实工具调用：注册、`ctx.tools.execute()` 批量调用、`ctx.appExit`、卸载清理。
- 保留 0.1/0.2 回归：兼容矩阵从 4 个精确版本扩到 5 个（新增 `0.3.0-rc.1`）。

**验收**：在隔离 profile 里 `dsh plugin add` 不再触发 `installation rejected`；`--dump-config` 出现 dsh-scout 层；13 个工具挂载；六步真实宿主链 PASS。

### F2 · 报告正文不再泄露内部枚举

0.9.5 新增的审计与行动文案不能把 `E3`、`unknown/needs_verification`、`blocking` 等内部值带回正文。正文只用人话；代码与枚举只保留在附录术语表和台账。

**验收**：`tests/acceptance.test.mjs` 与 `tests/completeness.test.mjs` 对正文做 `E[0-3]`、`src-\d+`、内部状态枚举三重否定断言。

### F3 · 导出簿记事件不再污染人类时间线

`case_exported` / `case_imported` / `case_rehydrated` 是簿记，不是证据。它们仍写入 `events.jsonl` 与 `report.json`，但不进入 `report.md` 的附录 E；因此同一 case 导出前后的 `report.md` 保持稳定。

## 4. 优化（Optimize）

### O1 · 变更类工具的摘要加入完整度

mutation envelope 从

```text
{ ok, caseId, decision, identity, counts, changed, nextActions, persist? }
```

升级为

```text
{ ok, caseId, decision, identity, counts,
  completeness: { score, grade, gaps, gapText? },
  changed, nextActions, persist? }
```

render 增加一行 `complete: N/100 (G) · 第一个缺口`，仍受 1024 B 整串上限约束。这样模型在每次写入后立刻知道「离可决策还差什么」，而不是等到最后才发现报告是骨架。

### O2 · 报告结构从 7 段扩展为 10 段 + 审计

保留 0.9.4 已稳定的 `## 30 秒结论` 与 `## 1–6` 编号，避免破坏既有读者与测试；在其后新增：

- `## 报告完整度`（放在 30 秒结论之后，先给结论再给证据面）
- `## 7. 决策依据（为什么是这个判断）`
- `## 8. 证据质量（这份报告靠什么支撑）`
- `## 9. 未知项（明确写出来）`
- `## 10. 下一步行动（按优先级）`
- `## 证据审计`
- `## 附录 E · 事件时间线`

附录 A/B 同时增列：来源的域名与引用次数；结论的置信说明与修订次数。

### O3 · 对比报告加入完整度与覆盖度矩阵

`scout_compare` 不再只比较「决策 + 前 3 条结论」；新增每个案例的完整度、等级、已核验/待确认、未调查维度、主要缺口，以及 11 个维度的覆盖度矩阵。

### O4 · 导出从「写文件」升级为「可校验清单」

`scout_export` 返回 `manifest: [{ name, bytes, sha256 }]` 与 `totalBytes`；完成标记仍在写入前降级、全部落盘后升级。外部工具无需信任插件，只要重算 SHA-256 即可验证导出没有被截断或替换。

## 5. 新增（Add）

### A1 · `scout_audit`（第 13 个工具）

只做一件事：返回 `{ caseId, score, grade, counts, issues, fixes, completeness }`。

- `issues` 按 `blocking` / `material` / `info` 排序；每条带 `code`、定位 `refs`、可执行 `fix`。
- `fixes` 去重且保持顺序，调用方执行第一条即可。
- 适合在 `scout_report` 之前调用，避免把完整报告读两遍。

### A2 · `report.json` 与 `buildReportJson()`

新增 `dsh-scout.report.v1` 机器可读档案：

```text
{ schemaVersion, case, identity, evidence: { metrics, sources },
  claims, coverage, interviewQuestions, completeness, audit,
  nextActions, timeline }
```

与人读的 `report.md` 同源、同决策、同完整度；`report.md` 写入导出目录，`report.json` 同时作为 `scout_report.reportJson` 返回。

### A3 · 完整度与审计的纯函数层

新增 `src/completeness.ts`，不依赖 fs / web / 时间：

- `computeCompleteness(case, { asOf? })`：10 项加权、缺口、指标、章节状态。
- `auditCase(case, { asOf? })`：把缺口转成按严重度排序的 issue/fix。
- `completenessSummary(case)`：给 envelope 的紧凑视图。

纯函数保证报告可确定性重放；`asOf` 默认取最新来源日期，审计工具可显式传“今天”来标记真正陈旧的来源。

## 6. 完整度合同（0.9.5 的核心）

| 维度 | 权重 | 满分条件 |
|---|---:|---|
| 案例基础 | 5 | 公司名与岗位名非空 |
| 主体核验 | 10 | `identityStatus === 'verified'`（corroborated 得 6） |
| 必需维度 | 10 | 岗位真实性 / 汇报关系 / 授权与职责均有 verified 结论 |
| 已核验比例 | 10 | verified / claims |
| 来源质量 | 10 | E3=1、E2=0.7、E1=0.3 的加权比例 |
| 来源独立性 | 10 | ≥3 个独立域名（2 个得 7，1 个得 3） |
| 结论有源 | 10 | 非 informational 结论全部有来源 |
| 可行动性 | 10 | 每条结论都有 nextAction |
| 风险覆盖 | 10 | risk 维度有 verified 结论（有结论但未核验得 6） |
| 新鲜度 | 10 | 最新来源 ≤90 天（≤180 得 7，≤365 得 4） |
| 矛盾扣分 | − | 每条 contradicted 扣 5，最多扣 10 |

等级：A ≥85，B ≥70，C ≥50，D <50。缺口码固定，渲染层负责本地化；因此中英文报告共享同一套判定。

## 7. 兼容与迁移

- 旧五文件导出仍可 `scout_import`；`report.md` / `report.json` 是可选渲染件。
- 旧 `case.json` 的 `language` 语义不变；没有完成标记的导出仍不会被自动回填。
- 0.9.4 的 `PLUGIN_VERSION`、`/scout status` 前缀、1024 B render 预算、12 个既有工具名与语义全部保留；0.9.5 只新增第 13 个工具与新的输出字段。
- 导出从五文件变六文件是**新增**而非替换：四份数据文件与完成标记的读取语义不变。

## 8. 验证计划

1. **单元 / 合同**：`npm test` 覆盖 schema、envelope、完整度、审计、报告章节顺序、`report.json` 确定性、旧导出兼容。
2. **验收脚本**：`npm run test:acceptance` 用真实研究 fixture 走完 start → ingest → verify → report → export → cold rehydrate，断言 17 项，包含完整度 ≥50、六文件、`report.json`、manifest 逐文件 SHA-256。
3. **真实宿主**：`npm run test:profile` 在隔离 profile 里安装 tarball，跑六步链；本版必须在 `dsh 0.3.0-rc.1` 上 PASS。
4. **兼容矩阵**：`npm run check:release` 在 5 个精确版本上跑同一道门禁（0.1.0-rc.6 / 0.1.2-rc.1 / 0.2.0-rc.2 / 0.2.1-alpha.2 / 0.3.0-rc.1）。
5. **发布前**：`env -u DSH_BIN npm run check:release`、`pnpm pack --dry-run`、README 版本引用守卫、CHANGELOG 发布事实回填。

## 9. 非目标（0.9.5 明确不做）

- 不做 client 面板 / Conversation Node；本版是 host-only。
- 不做评分 / 排名 / 自动投递；完整度是对**证据完整度**的度量，不是对候选人或公司的评分。
- 不重写 `ctx.storageDomain` 持久化；跨会话仍由六文件导出/导入承担。
- 不改变 PROCEED 的决策语义：仍要求主体 verified、所有非 informational 结论 verified、三个必需维度 verified。
- 不为完整度分数而鼓励重复登记来源；同 URL 仍去重，分数只是诊断。

## 10. 发布清单

- [x] `package.json` 0.9.5，`engines.dsh` / peer / devDeps 更新，lockfile 更新。
- [x] `src/completeness.ts` + `scout_audit` + `report.json` + manifest。
- [x] 报告 7–10 章、审计、时间线与对比矩阵。
- [x] 中英文 i18n 全量补齐；正文无内部枚举。
- [x] 单元 165 项、验收 17 项、真实宿主 0.3 六步链 PASS。
- [x] README / README.en / CHANGELOG / 产品契约 / 安装 checklist 更新。
- [x] 打 tag `v0.9.5`，跑 release workflow；五版本门禁通过，GitHub Release 与 tarball 已创建。
- [ ] npm 0.9.5 发布被 registry `E404` 阻塞（token 权限/过期）；凭证恢复后重新发布并回填 npm / shasum / integrity 事实。

## 11. 风险与边界

- **完整度不是事实真伪**：E3 来源也可能过期或错误；分数只衡量“证据面是否覆盖”，不替代人工复核。
- **新鲜度依赖证据日期**：报告默认以最新来源日期为基准；审计工具传“今天”时会正确暴露旧证据，但历史报告不会因时间流逝自动重算。
- **`corroborated` 仍是 E2 档**：多源一致不等于官方登记；签约/开票前仍需营业执照或官方登记页。
- **0.3 root registry 的行为**：插件只依赖公开的 `ctx.tools.register` / `execute` / `get`；如果未来 0.4 再改 root 选择方式，仍需要一次真实宿主回归。
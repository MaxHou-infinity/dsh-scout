# Changelog

本文件记录 `dsh-scout` 的显著变更。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

本文件从 0.9.1 开始记录；0.9.0 及更早版本的变更见仓库的 git tag。

## [0.9.8] - 2026-12-30

**已发布**（2026-12-30）：npm `dsh-scout@0.9.8`（`dist-tags.latest` = `0.9.8`），tarball `https://registry.npmjs.org/dsh-scout/-/dsh-scout-0.9.8.tgz`（**28 个文件**，unpacked 821,126 B，shasum `3fddf4ed8b081b3a4284f6a3ed1d22a475aebf7f`，integrity `sha512-99F/gBCPFZZ5KyIQ+3rsZ5ScWEGmeytyyKJi2ClJpVYyPcpl8/sJpqCwbBWp73WWR4l1cgY9OzazwvfoYeVlAg==`，**带 Sigstore provenance**），由 release workflow run `52767706258`（attempt 1）通过 GitHub Actions Trusted Publishing（OIDC）直接发布。GitHub Release [`v0.9.8`](https://github.com/MaxHou-infinity/dsh-scout/releases/tag/v0.9.8) 已创建，附件 `dsh-scout-0.9.8.tgz`（231,927 B，SHA-256 `e2d133ed2cc19fbaf53c4cd82c20f62be6f040462335335baa0b88c67e22cb5e`；由 `pnpm pack` 生成，与 npm registry 自行打包的 tarball 字节不同），git tag `v0.9.8`（annotated）指向提交 `31a4614`。0.9.8 是 DSH 0.4.1-alpha.1 的兼容性修复版本：该宿主把 `ctx.fs.writeText` 的第三参数从可选写守卫改为必需的 `FsWriteOptions`（`{ createMode }`），0.9.7 在该宿主上导出时写入完成标记被拒（`set createMode to an integer from 0o000 through 0o777 and put the write guard in options.expected`），夜间检查的 alpha 作业失败；latest/next（0.4.0-rc.2）正常。本版传入 `{ createMode: 0o644 }`，同时兼容旧宿主，不新增工具、命令、Skill、运行时契约或 client 入口。

### Fixed

- **DSH 0.4.1-alpha.1 导出失败**：`scout_export`（以及自动落盘）经 `persistFiles` 调用 `ctx.fs.writeText` 时现在传入 `{ createMode: 0o644 }`（共享工作区文件，与 DSH 文本工具默认一致）。旧宿主把同一个对象当作没有 `kind` 的 `expected` 守卫并忽略，因此整个声明范围保持可用。
- **夜间兼容检查 alpha 作业变红**：run `52643510825` 中 latest/next 通过、alpha 失败；修复后在 `0.4.0-rc.2` 与 `0.4.1-alpha.1` 上都通过完整六步真实宿主门禁。

### Changed

- **开发依赖对齐最新宿主**：`@deepseek-ai/dsh-tools` `0.4.0-rc.1` → `0.4.0-rc.2`；`@deepseek-ai/cordis` 保持 `4.3.0`，`@deepseek-ai/schemastery` 保持 `~3.21.0`；`pnpm-workspace.yaml` 的 `minimumReleaseAgeExclude` 同步到 `0.4.0-rc.2` 系列。
- **门禁矩阵与默认宿主**：`scripts/check-release.mjs` 的精确版本矩阵加入 `0.4.0-rc.2` 与 `0.4.1-alpha.1`（九个版本），`scripts/profile-smoke.mjs` 的默认 `DSH_VERSION` 改为 `0.4.0-rc.2`。
- **发布文档与守卫**：README / README.en / 产品契约 / 安装 checklist 的当前版本、兼容范围、验证矩阵与路线图同步更新；测试里的版本字面量、默认宿主断言同步到 0.9.8，并让 `tests/tools.test.mjs` 的 fs mock 按新宿主校验 `createMode`。

### Verification

- `DSH_VERSION=0.4.0-rc.2 npm run test:profile`：PASS。
- `DSH_VERSION=0.4.1-alpha.1 npm run test:profile`：PASS。
- `npm test`：167/167；`npm run test:acceptance`：17/17；`npm run check:release`：PASS（9 DSH versions, `>=0.1.0-rc.6 <0.5.0-0`）；`pnpm pack --dry-run`：PASS。
- release workflow run `52767706258`：九版本门禁、`pnpm pack`、`npm publish`（OIDC，带 provenance）与 GitHub Release 全部 success；push CI run `52694376210` success；随后触发的夜间兼容工作流 run `52694385775`：latest / next / alpha 三个作业全部 success。

### Known boundaries

- **`0.4.1-alpha.1` 是精确版本认证**：声明范围 `<0.5.0-0` 覆盖整个 0.4 线，但未来 0.4.x 仍需夜间 channel 检查与实测。
- **写守卫不使用**：插件导出始终无条件写文件；新契约中的 `expected` 守卫未启用，替换文件时保留目标原有的读、写、执行权限位（`createMode` 只作用于新文件）。

## [0.9.7] - 2026-12-28

**已发布**（2026-12-28）：npm `dsh-scout@0.9.7`（`dist-tags.latest` = `0.9.7`），tarball `https://registry.npmjs.org/dsh-scout/-/dsh-scout-0.9.7.tgz`（**28 个文件**，unpacked 814,102 B，shasum `1f598feb52ecdecbbd2aeb992d2619938f876620`，integrity `sha512-+5vYrevU6FSWeo0YvnJCkRe4pc5mgOi8/Be8yEiHXd+wY00GptMfULZL85+kYudMgQljoKfBqNc7rNpAwsSb6A==`，**带 Sigstore provenance**），由 release workflow run `52199821396`（attempt 2）通过 GitHub Actions Trusted Publishing（OIDC）直接发布；attempt 1 因 trusted publisher 配置超过 2 天未完成首次发布而过期（token exchange 失败被 npm 报为 `ENEEDAUTH`），在 npmjs.com 重建后重跑成功。GitHub Release [`v0.9.7`](https://github.com/MaxHou-infinity/dsh-scout/releases/tag/v0.9.7) 已创建，附件 `dsh-scout-0.9.7.tgz`（229,866 B，SHA-256 `026f8b149d5011bc7c985d2e1911738873a58b88304dd9b39e1598d78640204d`；由 `pnpm pack` 生成，与 npm registry 自行打包的 tarball 字节不同），git tag `v0.9.7`（annotated）指向提交 `9a9b380`。0.9.7 是兼容性修复版本：DSH 0.4.0 线发布后（`latest` / `next` = `0.4.0-rc.1`，`alpha` = `0.4.0-alpha.3`），`engines.dsh` 的旧上界 `<0.4.0-0` 让插件管理器在安装阶段直接拒绝 `dsh-scout@0.9.6`，夜间兼容工作流三个渠道全部失败；本版把声明与工具 peer 扩到 `<0.5.0-0>`，并在真实宿主上重跑完整六步门禁。不新增工具、命令、Skill、运行时契约或 client 入口。

### Fixed

- **DSH 0.4.0 线安装被拒**：夜间检查的 `latest` / `next` 作业解析到 DSH `0.4.0-rc.1`、`alpha` 作业解析到 `0.4.0-alpha.3` 后，三个作业都在 profile 安装步骤被 `incompatible-version` 拒绝（`requirements {"engines.dsh":">=0.1.0-rc.6 <0.4.0-0"}`）。本版扩大兼容声明并在两个精确版本上实测通过。
- **夜间兼容检查长期变红**：适配后的版本落在夜间检查每天解析的三个渠道内，不再需要逐 profile 做精确版本豁免。

### Changed

- **DSH 兼容范围**：`engines.dsh` 与 `peerDependencies['@deepseek-ai/dsh-tools']` 由 `>=0.1.0-rc.6 <0.4.0-0` 扩到 `>=0.1.0-rc.6 <0.5.0-0`；`@deepseek-ai/cordis` peer 保持 `>=4.0.2 <5`，不缩窄旧宿主兼容面。DSH 0.3.0-rc.2 → 0.4.0-rc.1 的升级指南没有触及本插件使用的接口（`ctx.tools.register` / `defineTool`、`ctx.get('fs')`、`ctx.appExit`、`ctx.effect`），插件源码无需改动。
- **开发依赖对齐最新宿主**：`@deepseek-ai/dsh-tools` `0.3.0-rc.2` → `0.4.0-rc.1`，`@deepseek-ai/cordis` `4.2.0` → `4.3.0`，`@deepseek-ai/schemastery` `~3.20.0` → `~3.21.0`；`pnpm-workspace.yaml` 的 `minimumReleaseAgeExclude` 同步到 `0.4.0-rc.1` 系列。
- **门禁矩阵与默认宿主**：`scripts/check-release.mjs` 的精确版本矩阵加入 `0.4.0-rc.1`（七个版本），`scripts/profile-smoke.mjs` 的默认 `DSH_VERSION` 改为 `0.4.0-rc.1`。
- **发布文档与守卫**：README / README.en / 产品契约 / 安装 checklist 的当前版本、兼容范围、验证矩阵与路线图同步更新；测试里的版本字面量、兼容范围与默认宿主断言同步到 0.9.7。

### Verification

- `DSH_VERSION=0.4.0-rc.1 npm run test:profile`：PASS（六步真实宿主链 + 负向对照，13 个工具挂载）。
- `DSH_VERSION=0.4.0-alpha.3 npm run test:profile`：PASS。
- `npm test`：167/167；`npm run test:acceptance`：17/17；`npm run check:release`：PASS（7 DSH versions, `>=0.1.0-rc.6 <0.5.0-0`）；`pnpm pack --dry-run`：PASS。
- release workflow run `52199821396`：attempt 1 的七版本门禁与 `pnpm pack` 通过，`npm publish` 因 trusted publisher 配置过期报 `ENEEDAUTH`；重建配置后 attempt 2 的七版本门禁、`pnpm pack`、`npm publish`（OIDC，带 provenance）与 GitHub Release 全部 success。
- push CI run `52197799628`：success；重新触发的夜间兼容工作流 run `52197802791`：latest / next / alpha 三个作业全部 success。

### Known boundaries

- **`0.4.0-rc.1` 是精确版本认证**：声明范围 `<0.5.0-0` 覆盖整个 0.4 线，但未来 0.4.x 仍需夜间 channel 检查与实测。
- **旧宿主回归面保留**：`0.1.0-rc.6` 至 `0.3.0-rc.2` 的五个精确版本仍在发布门禁矩阵中，作为兼容范围下界与旧线回归。

## [0.9.6] - 2026-12-14

**已发布**（2026-12-15）：npm `dsh-scout@0.9.6`（`dist-tags.latest` = `0.9.6`），tarball `https://registry.npmjs.org/dsh-scout/-/dsh-scout-0.9.6.tgz`（**28 个文件**，unpacked 806.6 kB，asset 226,266 B），shasum `f8effc9a9aeb2f14997c9c6f34e99ec04d6a74d8`，integrity `sha512-aeSroMYNdpixC062zOwZvbpYwT7OMi8FKdQ41x5pkLaTfO+ppnyHKcodh7ecPg3eD7D7osNoHUx95snz7IgWYQ==`，**不带 Sigstore provenance**（本次由浏览器 OTP 认证后的本地 `npm publish` 补发，npm registry 无 attestations）。GitHub Release [`v0.9.6`](https://github.com/MaxHou-infinity/dsh-scout/releases/tag/v0.9.6) 已创建并附同字节的 `dsh-scout-0.9.6.tgz`（SHA-256 `c5d3e48707cfb13c51013e43753afd2d6888a23e631bbbf45320416e12b9e7c4`）；git tag `v0.9.6` 指向 merge commit `91478f6`。发布 workflow run `49324218426`（attempt 2）的六版本门禁与 `pnpm pack` 通过，但自动 `npm publish` 被 EOTP（2FA）拦截。0.9.6 是 0.9.5 的收口版本：它把最新宿主 **DSH `0.3.0-rc.2`** 纳入真实宿主认证与精确版本矩阵，关闭 0.9.2 遗留的 **G1**（同一案例冷启动后理由措辞改变），并把 0.9.5 的 **SHA-256 清单写进导出完成标记**——导出目录离开工具返回值后仍可独立校验。不新增工具、不改决策规则、不开启 client 面板或 `storageDomain` 重写。

### Added

- **完成标记持久化完整性清单**：`export.complete.json` 的最终版本（`complete: true`）新增 `integrity`：
  `{ algorithm: 'sha256', files: [{ name, bytes, sha256 } × 6], totalBytes }`。清单覆盖六个数据文件，文件字节与 SHA-256 逐项可核对；`complete: false` 的过渡标记不写 `integrity`，旧 0.9.1–0.9.5 导出没有它仍可导入与惰性回填。
- **真实宿主门禁的两条新正向断言**：`scripts/profile-smoke.mjs` 在 STEP 2 从磁盘读取最终标记，重算六个文件的字节数与 SHA-256 并对照 `integrity`；在 STEP 4 断言 `decisionReason` 与 `decisionReasonCode` 在冷启动回填前后不变。
- **六版本兼容矩阵**：`scripts/check-release.mjs` 的精确版本列表加入 `0.3.0-rc.2`（`0.1.0-rc.6` / `0.1.2-rc.1` / `0.2.0-rc.2` / `0.2.1-alpha.2` / `0.3.0-rc.1` / `0.3.0-rc.2`）；`profile-smoke` 默认运行时也改为 `0.3.0-rc.2`。

### Changed

- **新案例从创建起就是规范决策**：`createCase()` 改为调用 `decideCase()` 产出理由与 `decisionReasonCode`；`defaults.initialDecisionReason` 不再被任何内建路径读取，只保留为值为规范理由的 `@deprecated` 别名，兼容公开 `ScoutStrings` 类型的既有消费者。`scout_start` 首次返回即带 `decisionReasonCode: "identity"`；模型可见理由从「尚未完成公司主体和岗位授权核验。」改为「公司主体仍未核验，不能直接推进。」（英文同步），`decision` 仍为 `VERIFY`，判定规则不变。
- **开发依赖对齐最新宿主**：`@deepseek-ai/dsh-tools` 由 `0.3.0-rc.1` 升到 `0.3.0-rc.2`；声明的 `engines.dsh` 与工具 peer 范围保持 `>=0.1.0-rc.6 <0.4.0-0`，不缩窄旧版回归面。`pnpm-workspace.yaml` 记录 pnpm 的 `minimumReleaseAgeExclude`，允许 CI 在 rc.2 刚发布后解析该精确版本。
- **工具说明与文档纠正**：`scout_export` 描述由「五文件」改为六文件并说明最终标记的完整性清单；`scout_import` 改称「导出目录」，不再写死五文件。README / README.en / 产品契约 / 安装 checklist 的当前版本、运行时版本与矩阵同步更新；README 路线图补齐 0.9.3–0.9.6。

### Fixed

- **G1 · 冷启动改写决策理由**：创建、导出、冷启动回填、同语言导入现在产出逐字段一致的 `decisionReason` / `decisionReasonCode`。0.9.2 门禁发现文档里记录的「初始文案 → 规范文案」路径不再存在；五文件旧导出仍可导入，首次重算补上规范值。
- **0.9.5 的完整性清单活在工具结果里**：`scout_export` 的 `manifest` 仍返回七个文件（含完成标记自身），但标记无法哈希自己；因此最终标记的 `integrity.files` 只列六个数据文件，与 `complete: true` 一起落盘。两个 `totalBytes` 的含义在 README / 契约中分开写清。
- **兼容性声明缺少最新版本证据**：0.9.5 只在 `0.3.0-rc.1` 上做过真实宿主验证；0.9.6 在 `0.3.0-rc.2` 上重跑同一条六步链并把它加入发布门禁矩阵。

### Verification

- `npm test`：167/167；`npm run test:acceptance`：17/17；`pnpm pack --dry-run`：PASS。
- PR CI run `49321581077`（head `b9d5e2a`）与合并后 main CI run `49324135887`（merge commit `91478f6`）均 success：`dsh-scout release gate: PASS (6 DSH versions, >=0.1.0-rc.6 <0.4.0-0)`。
- 本地 `DSH_VERSION=0.3.0-rc.2 npm run test:profile` PASS；`DSH_VERSION=0.1.0-rc.6`（Node 24.22.3 + npm 11.21.3）PASS。
- release workflow run `49324218426`：attempt 1 的 `Publish to npm` 以 `E404` 失败（旧 token）；更换 token 后的 attempt 2 六版本门禁与 `pnpm pack` 通过，但 `Publish to npm` 以 `EOTP` 失败（账号开启 2FA）。最终以浏览器 OTP 认证的本地 `npm publish` 补发成功，npm registry 的 `0.9.6` 元数据于 `2026-12-15T00:45:41Z` 出现；`Create GitHub Release with tarball` 步骤 skipped（GitHub Release 由本地同字节 tarball 另行创建）。

### Known boundaries

- **完整性只证明字节未被替换**：重算 SHA-256 只能确认数据文件与完成标记一致；若有人同时重写数据文件与标记，仍可重新生成一致哈希。它不替代来源质量判断或人工复核。
- **`0.3.0-rc.2` 是精确版本认证**：`<0.4.0-0` 的声明范围不等于未来 0.3.x 自动通过；新版本仍需夜间 channel 检查与实测。
- **`engines.node` 没有跟随 DSH 0.3 的 Node 下界收窄**：它仍是本插件自身的最低版本 `>=22.19.0`；DSH 0.3 对 Node 24.22.3 / 26.13.1 的要求由宿主安装承担。
- **补发没有 Sigstore provenance**：workflow 的自动 `npm publish --provenance` 被账号 2FA 的 `EOTP` 拦截；本次 0.9.6 通过浏览器 OTP 认证的本地 `npm publish` 发布，npm registry 的 `dist.attestations` 为空。发布后已配置 npm Trusted Publisher（GitHub Actions，repo `MaxHou-infinity/dsh-scout`，workflow `release.yml`，publish 权限），并把该 workflow 切换到 OIDC；下一版将首次实测这一路径。
- **OIDC 发布路径待下一版实测**：刷新后的 `NPM_TOKEN` 不再被 release workflow 读取；未来自动发布依赖 npm Trusted Publishing 配置。0.9.6 本身已经上线，未用 OIDC 重发；若下一次 workflow 失败，仍是配置/版本兼容问题而不是包内容问题。

## [0.9.5] - 2026-12-14

**待发布 npm**（2026-12-14）：开发、测试与 GitHub Release 均已完成；npm 发布被 registry 权限错误阻塞（`E404` on `PUT https://registry.npmjs.org/dsh-scout`，release workflow run `49198359833` 的五版本门禁通过、`Publish to npm` 失败）。GitHub Release `v0.9.5` 已创建并附 `dsh-scout-0.9.5.tgz`（220,641 B）。0.9.5 的主题是「**兼容最新 DSH + 把工具输出升级为可审计的完整档案**」：0.9.4 在桌面 App 当前的 DSH `0.3.0-rc.1` 上会被插件管理器的 `engines.dsh` 门禁直接拒绝；本版把范围扩到 `>=0.1.0-rc.6 <0.4.0-0` 并在 0.3 的 root tool registry 上实跑通过。报告不再只是“读得下去”，而是对**完整度**负责：新增 0-100 分 / A-D 等级、决策依据与反证路径、证据质量、未知项、排序行动清单、证据审计，以及机器可读的 `report.json` 与 SHA-256 导出清单。

### Added

- **报告完整度合同**：`computeCompleteness()` 以 10 个维度加权（主体、三个必需岗位维度、已核验比例、来源质量、来源独立性、结论有源、可行动性、风险覆盖、新鲜度，矛盾扣分），输出 `score`、`grade`、`gaps`、`metrics`、`sections`；报告新增 `## 报告完整度` 区块，写明“还缺什么”与“到下一档还差多少分”。
- **决策依据 / 证据质量 / 未知项 / 下一步 / 证据审计**：报告新增 `## 7–10` 与审计区块。决策依据给出支撑、阻断与**会改变判断的证据**；证据质量给出官方/独立/单方来源分层、独立域名、超 180 天来源、孤立来源、单来源结论；未知项显式列出未调查维度与 unknown/needs_verification 结论；下一步按阻断/重要排序；审计逐条给出问题与修复。
- **`scout_audit` 工具（第 13 个）**：只返回 `{ caseId, score, grade, counts, issues, fixes, completeness }`，按严重度列出每个证据问题与修复动作，适合在结论/导出前单独调用。
- **`scout_report` 结构化输出**：返回值新增 `completeness`、`audit`、`reportJson`；`reportJson` 是 `dsh-scout.report.v1` 的完整档案（决策、主体、来源指标、台账、覆盖度、问题、行动、时间线）。
- **导出新增 `report.json` 与 SHA-256 清单**：六文件导出（case/sources/claims/events/report.md/report.json）+ 完成标记；`scout_export` 返回 `manifest: [{ name, bytes, sha256 }]` 与 `totalBytes`，离开插件后仍可独立校验。
- **对比报告新增完整度与覆盖度矩阵**：`scout_compare` 增加每个案例的完整度/等级/缺口，以及 11 个调查维度的已核验/待确认矩阵。
- **变更类工具回报完整度**：mutation envelope 新增 `completeness: { score, grade, gaps, gapText? }`；render 增加一行 `complete: N/100 (G)`，仍受 1024 B 整串上限约束。

### Changed

- **DSH 兼容范围**：`engines.dsh` 与 `peerDependencies['@deepseek-ai/dsh-tools']` 由 `>=0.1.0-rc.6 <0.3.0-0` 扩到 `>=0.1.0-rc.6 <0.4.0-0`；devDependencies 升级到 `@deepseek-ai/dsh-tools@0.3.0-rc.1` / `@deepseek-ai/cordis@4.2.0`，schemastery 对齐宿主 `~3.20.0`，新增 `@types/node` 构建依赖。
- **导出契约从五文件升级为六文件**：`report.json` 是同一份档案的机器可读副本；`scout_import` 仍兼容没有 `report.md` / `report.json` 的旧五文件导出。
- **报告时间线只保留证据事件**：`case_exported` / `case_imported` / `case_rehydrated` 属于簿记，不再进入人类可读时间线（仍完整保留在 `report.json` 与 `events.jsonl`），因此同一 case 的 `report.md` 在导出前后保持稳定。
- **正文继续避免内部代码**：`E3` / `E2` 与内部枚举只留在附录术语表与台账；主体核验等级、决策依据、审计文案改用人话。

### Fixed

- **0.9.4 在 DSH 0.3.0-rc.1 上无法安装**：插件管理器以 `engines.dsh` 判定不兼容并回滚安装（实测 `installation rejected ... requirements {"engines.dsh":">=0.1.0-rc.6 <0.3.0-0"}`）。0.9.5 扩大范围并在该版本上跑通 install → mount → real tool calls → export → cold restart → uninstall。
- **报告不再“看起来完整”**：此前报告没有完整度、证据质量、未知项与反证路径，读者无法判断哪些结论只是骨架；现在完整度分数与缺口直接进入正文，且每次 mutation 都回报。
- **导出无法自证完整性**：新增每文件 SHA-256 与总字节数，配合完成标记形成可外部校验的清单。

### Known boundaries

- **npm 0.9.5 尚未发布**：release workflow 的五版本门禁与 `pnpm pack` 均通过，但 `npm publish` 以 `E404` 失败（registry 拒绝 `PUT /dsh-scout`，通常是 token 过期或缺少该包的发布权限）。GitHub Release `v0.9.5` 与 tarball 已创建；npm 用户暂时继续安装 0.9.4，或在 CLI profile 里用 `file:` 指向 release 附件。
- **0.3 root registry 的验证面**：真实宿主门禁覆盖安装、13 个工具挂载、真实工具调用、导出、冷重启、惰性回填、跨语言导入与卸载；仍未覆盖真实 LLM / agent loop / approval 策略。
- **完整度不是事实真伪**：分数衡量证据面是否覆盖，不替代人工复核；`corroborated` 仍是 E2 档，签约/开票前仍需官方登记页。

## [0.9.4] - 2026-11-07

**已发布**（2026-11-07）：npm `dsh-scout@0.9.4`（`dist-tags.latest` = `0.9.4`），tarball `https://registry.npmjs.org/dsh-scout/-/dsh-scout-0.9.4.tgz`（**25 个文件**，unpacked 681.7 kB，asset 196,111 B），shasum `931e71f1481677f342e047bba1ca0045ff4835fe`，integrity `sha512-oMbdYkdONPmKVtY5hz/6YS+aj/YfYoP976MNk5RdyE/FxCaSAFXpE387HHPP6u0UpYYvldp+aNTjJ78uLK0C4w==`，带 **Sigstore provenance**（attestations 由 npm registry 提供）。由 GitHub Actions 以 `npm publish --provenance --access public` 发布；git tag `v0.9.4`（annotated，指向 `96d3f89`）与 GitHub Release `v0.9.4`（附件 `dsh-scout-0.9.4.tgz`，196,111 B）同批创建；发布 workflow run `42345995305` success（四版本 release gate → `pnpm pack` → npm publish → GitHub Release）。发布前验收：`npm test` **158/158**、`test:profile` PASS（六步真实宿主链，dsh 0.2.1-rc.5）、`npm run test:acceptance` **15/15**、`env -u DSH_BIN npm run check:release` **4/4 PASS**。

0.9.4 的主题是「在真实宿主里能用 + 报告让人读得下去」：修复桌面 App 下导出写不进会话工作区的 P0，补齐主体核验的字段级证据，并把报告从「按内部数据模型平铺」重构为「按决策阶段组织」的可读结构。

### Added

- **阶段式报告（v2）**：`report.md` 重排为 30 秒结论 → 公司与主体 → 已确认的事实（业务/资本/组织）→ 线索与待确认（面试确认/外部可查/说法冲突）→ 风险与红旗（按严重度）→ 面试问题（按主题，≤12）→ 距离下一步还差什么 → 附录 A 来源表 / B 技术台账 / C 调查覆盖度 / D 术语表。正文不再出现 E0–E3、source id 或内部枚举，改用人话标签与短来源名 + 采集日期；E 码只保留在附录术语表与台账。
- **主体核验分档与字段级 provenance**：`identityStatus` 增加 `corroborated`；`scout_verify_identity` 支持可选 `fieldSources`（逐字段来源，须为 `sourceIds` 子集）。E3 注册类来源支撑统一社会信用代码才算 `verified`，两个独立来源覆盖全部字段为 `corroborated`，报告与决策理由明确标注「非官方登记核验」。
- **来源元数据升级**：同一 URL 再次登记时，显式更强的 `evidenceLevel` / 不同 `sourceType` / 新标题会升级已有来源并记录 `source_updated` 事件（E3 升级仍受授权域约束）。
- **面试问题字段**：`scout_add_claim` / `scout_ingest` 支持可选 `interviewQuestion`（ingest 草稿还支持 `nextAction` / `confidenceNote`）；只有显式问题与精选问题进入问题列表。
- **紧凑摘要与下一步**：搜索摘要显示新来源标题与 host，ingest 摘要区分「+N sources, +M claims」；空 case 的 `nextActions` 由状态合成（核验主体/登记来源/补必需维度）。
- **验收脚本**：新增 `scripts/acceptance-report.mjs` 与 `npm run test:acceptance`（受限文件系统 + 会话沙箱策略 + 完整 case + 工作区导出 + 冷启动回填，15 项断言）。

### Changed

- 面试问题不再由 `claim.nextAction` 生成（研究动作不再冒充面试问题）；`corroborated` 的决策理由按「是否仍有未核验结论」分两种措辞。
- URL 去重归一化会剥掉 `utm_*` / `hmsr` 等追踪参数；来源类型推断新增 App Store → `company_official`、中文工商聚合站 → `public_database`。
- `scout_import` 校验来源/claim 的枚举与字段，非法等级不再被 `NaN` 比较放过；旧导出仍可导入。
- **zh-CN 报告字节基线随本轮报告重构更新**（0.9.3 起的「除 Coverage 外逐字节不变」在 0.9.4 明确升级为阶段式报告新基线；`tests/model.test.mjs` 的 golden 已同步）。

### Fixed

- **P0 · 桌面宿主导出失败**：导出 / `autoPersist` 未向受限 fs 后端传 per-call 沙箱策略，桌面 App 下写会话工作区被 `FS_SANDBOX_DENIED` 拒绝（只有临时目录可写）。现在从 `sandboxPolicy.resolve({session})` 取策略并作为 `writeText` 第 5 参数传入；失败时附可执行提示。
- `/scout export <caseId> [targetDir]` 冷启动不回填、`[targetDir]` 被静默忽略：现在与工具同一状态机并真正使用 targetDir。
- 冷启动后同名 `scout_start` 静默覆盖磁盘完成导出（数据丢失）：现在默认拒绝，提示 `scout_import` / 换 id / `overwrite:true`。
- 同一 URL 二次登记静默丢弃显式元数据；重复 ingest 同一批 claim 导致台账翻倍。
- `caseId` 可含 `../`、公司名/岗位可为空；`fieldSources` 可引用 `sourceIds` 之外的来源。

### Known boundaries

- 兼容矩阵新增本轮实测宿主 **dsh 0.2.1-rc.5**；`engines.dsh` 范围通过不等于 fs 写语义通过，桌面安装后仍需人工复测一次默认 `scoutDir` 导出与冷启动回填。
- `corroborated` 只是决策可用的分档，不改变 E3 证据定义；PROCEED 仍要求所有非 informational claim 与三个必需岗位维度 verified（决策语义拆分留给 0.10.0）。
- 验收脚本是真实插件代码 + 真实 fs 沙箱契约 + 脚本驱动，不经过 LLM agent loop。

## [0.9.3] - 2026-10-13

**已发布**（2026-10-13）：npm `dsh-scout@0.9.3`（`dist-tags.latest` = `0.9.3`），tarball `https://registry.npmjs.org/dsh-scout/-/dsh-scout-0.9.3.tgz`（**23 个文件**），shasum `45d3dc0d3b2e61840c8549bd8021798fae32b8c3`，integrity `sha512-x88Ar9Oi8RUK/PNtG/akox+MCJFBD2ajP95MwWGiodNtoDsz4Zsm4tx2BQU9KjChYq/YZnr1aWBl/uGYPWduqg==`，带 **Sigstore provenance**（透明日志 `https://search.sigstore.dev/?logIndex=3245268322`），由 GitHub Actions 以 `npm publish --provenance --access public` 发布；git tag `v0.9.3`（annotated，指向 `3634c2c`）与 GitHub Release `v0.9.3`（附件 `dsh-scout-0.9.3.tgz`，158,725 B）同批创建；发布 workflow run `38428072425` success（2026-10-13 16:08:46Z → 16:29:14Z，约 20 分 28 秒：四版本 release gate → `pnpm pack` → npm publish → GitHub Release）。发布前验收：`npm test` **134/134**、`test:profile` PASS（六步真实宿主链）、`pnpm pack` 23 个文件、`env -u DSH_BIN npm run check:release` **4/4 PASS**；独立验证 [verification-0.9.3.md](docs/verification-0.9.3.md)（仓库文档，不在 npm 包内）判定 **GO**。

**发布时移动过一次 tag，如实记录**：首次 tag `v0.9.3` 指向 `6b8b9ab`，release workflow run `38426795876` 在 14 秒内（job 15:59:47Z → 16:00:01Z）挂在 `Run the release gate`——验证套件 V4 派生一个子进程跑出厂 README 守卫，却把断言压在 spec reporter 的汇总行上；Node 的默认 test reporter 跨大版本不稳定（CI 的 Node 22 对管道子进程打印 TAP 的 `# fail 0`，本地 Node 26 打印 spec 的 `fail 0`），子进程两种情况下都 18/18 通过，断言只在 CI 用的 Node 22 上失败。**当时 `Pack the tarball` / `Publish to npm` / `Create GitHub Release with tarball` 全部 skipped，没有任何东西发出去。** 修复提交 `3634c2c`（子进程固定到 TAP reporter、断言改读 TAP 失败数与退出码、用 `process.execPath`、剥离 `NODE_OPTIONS` 里的 test-runner 旗标）后删除 tag 并重建，第二次 run `38428072425` 成功。这是本轮"本地绿、CI 红"的实例：0.9.3 的全部工作就是把静默漂移变成可见失败，而这次先被拦下的是发布流程自己。

0.9.3 的主题是**安装体验**，不加功能、不改运行时契约。缘起是一份在真实桌面 App 上完整走完安装的评审：README 的「三条已验证路径」对桌面 App 用户**全部不可用**——桌面版的 `desktop` profile 被 Electron 应用独占，CLI 对它的所有 `dsh plugin` 子命令都按 profile 名硬拒绝（`error: profile "desktop" is managed exclusively by the Electron application`，连兼容性逃生门 `allow-version` 一起拒绝），而桌面 App 恰恰是这类插件最主流的入口。本版把「App 内安装」补成主路径，并给安装补上可执行的判据。

### Added

- **README 新增「路径 0：桌面 App」**（README.md / README.en.md 逐段同步）：说明 `desktop` profile 的独占拒绝与「这是按 profile 名的硬拒绝、所有 `dsh plugin` 子命令都会命中」，给出**侧边栏 → 插件页**里的安装串 `dsh-scout@0.9.3`，并写明装完无需重启——实测 12 个 `scout_*` 工具即时注入当前会话。
- **README 新增「装上了吗（成功判据）」**：桌面**四条**判据，且**区分两个 GUI 面**——**侧边栏 → 插件页**的「已安装」里找到 `dsh-scout`、打开**详情页**看 `v0.9.3`（版本号只在这一页）→ **设置 → 内置插件 → 插件列表**看该行**已启用 + 运行中**（不是**已停用**/**启动失败**/**条件启用**；这一页不显示版本号）→ 新开一轮对话出现 12 个 `scout_*` 工具 → `/scout status <caseId>` 命中且输出末尾带 `· dsh-scout 0.9.3`；CLI 用 `dsh --profile <your-profile> --dump-config | grep -A2 'dsh-scout'`，并点明「组合进去 ≠ 运行时挂上了」，最可靠的判据始终是那 12 个工具与 `/scout`。
- **README 新增「卸载与升级」**：CLI 的 `add dsh-scout@<new-version>` / `remove dsh-scout` 与桌面 App 的**侧边栏 → 插件页**两条写法，并说明安装失败会回滚 profile 清单与 lockfile。
- **README 补 `compatibility.json` 手动豁免路径**（评审 P2-3）：桌面用户拿不到 `allow-version`，文档给出 profile 目录下该文件的平铺 JSON 写法（精确 `package@version` → 精确 DSH 版本数组，示例 `{"dsh-scout@0.9.3": ["0.2.0-rc.2"]}`），并复述同一组边界、`--accept-risk` 风险确认与「写法不合规的记录被忽略并告警」的读取行为。
- **门禁守护 README 的版本引用**（评审 P2-4）：README / README.en.md 里**活的**版本引用——`dsh-scout-<version>.tgz`、安装命令里的 `dsh-scout@<version>` 操作数、`compatibility.json` 的 `"dsh-scout@<version>"` 键、git ref `#v<version>`——必须等于 `package.json` 的 version。守卫同时落在 `tests/package.test.mjs`（每次 `npm test`、CI，毫秒级）与 `scripts/check-release.mjs` 最前面（独立第二实现，README 过期时不必先跑完整套单测与约两分钟的四版本矩阵）。历史提及（实测矩阵、路线图、发布叙述）按设计不在守卫范围。

### Changed

- **安装章节上移到「快速上手」之后**，三条 CLI 路径降级为「CLI / 自建 profile 用户适用」；`scout-demo` 这类**虚构** profile 名改为显式占位符 `<your-profile>`，附「怎么知道我的 profile 名」（没有 `dsh profile list` 子命令，直接 `ls ~/.dsh/profiles`）与「照抄示例名不会报错、只会把插件静默装进另一个 profile」的陷阱说明。
- **git 安装路径保留但降级**到「其他安装方式与取舍」表，标注**不推荐**：仓库不含 `dist/`，`prepare` 会跑 `tsc` 并安装 devDependencies，是三条路径里唯一会执行代码的；只保留「需要未发布提交时」的理由。示例 ref 由不可执行的 `#<commit>` 改为**真实 tag**（`github:MaxHou-infinity/dsh-scout#v0.9.3`；仓库自 `v0.3.0` 起共 10 个 tag，`v0.9.1` 是本地迭代版、未打 tag——评审「git tag 为空」的判断与事实不符）。
- **主安装命令显式锁版本**（`dsh-scout@0.9.3`，不再是裸包名）：pnpm ≥ 11 的最小发布年龄（minimum release age）保护会让刚发布的版本被静默跳过、回退到旧版；该说明从「注意事项」降为路径 0 下的一句注解，现象 / 原因 / `minimumReleaseAgeExclude` 特征全部保留。
- **Node 要求的适用范围**：「Node ≥ 22.19」只对 CLI / 门禁路径成立；桌面 App 自带 node / pnpm 运行时（实测 node 24.21.0 + pnpm 11.7.0），无需安装 Node。
- **桌面场景建议绝对 `scoutDir`**：默认 `./dsh-scout` 依赖 cwd，桌面会话的 cwd 语义与 CLI 不同；文档建议在 `~/.dsh/profiles/desktop/cordis.patch.yml` 里给 `id: dsh-scout` 配绝对路径，并提示该文件由 App 维护、手改前先退出 App。
- **`/scout status <caseId>` 的输出尾部新增 `· dsh-scout 0.9.3`**：纯追加，原有前缀逐字节不变，`status` 之外的子动作不受影响。这是 0.9.3 唯一的**用户可见输出变化**，用途是让桌面用户自证「运行时真正加载的是哪个版本」——桌面既看不到 stderr、也没有运行日志。版本号取自源码常量 `PLUGIN_VERSION`（`src/index.ts`），随发布手动 bump，不从 `package.json` 运行时读取。
- **加载横幅（评审 §5.3）不做，改为让状态在两个 GUI 面里可读**：取证显示桌面 App 的 stderr 不可见——Electron 主进程的 fd0/fd1/fd2 全部指向 `/dev/null`（host 进程的 fd1/fd2 是通向主进程的管道，主进程再 pipe 到 `/dev/null`），`~/Library/Logs/DeepSeek Harness/` 为空目录、全盘没有 DSH 运行日志，`ctx.logger()` 也没有落盘出口（cordis 只有内存 ring buffer exporter，其 `startupLogs` 只在 `StartupError` 分支挂上）——加一行加载横幅**没有用户看得到**。落点改为文档与验收 checklist 写清 GUI 里**两个各答一个问题**的面：① **侧边栏 → 插件页**（`dsh-client-ui-plugin-manager`）是**管理面**，回答安装 / 启用 / 移除与**装的是哪版**（**详情页**标题旁的 `v{version}`，来自 `BundleInfo.version`；列表卡片只有「实验性 / 异常」状态标签）；② **设置 → 内置插件 → 插件列表**（`dsh-client-ui-settings-plugin-inventory`）是**只读检查面**，回答**装没装 / 为什么没生效**——按「会话插件 / 全局插件」分组，用**已启用 / 已停用 / 启动失败 / 条件启用**标签与**运行中 / 启动失败 / 等待依赖 / 未运行**运行状态说话，**不显示版本号**（wire 行只有 `{ entryId, moduleName, meta?, enabled, fiberPhase }`）。关键依据：启动时被禁用的插件行（peer 版本不匹配是其中一种）已被投影到这一页的「已停用」——宿主侧就是 `enabled: !entry.disabled`（`dsh-host-plugin-inventory/lib/index.js:131`）——所以那行被丢进 `/dev/null` 的 stderr，答案早就在 GUI 里；**插件被 disabled 时它自己不可能输出任何东西**，这正是「没有任何报错」在桌面必须去 GUI 查的理由。

### Docs

- **新增 `docs/install-verification.md`**：把桌面 App 安装固化成可执行的手工验收 checklist（Lane D）——确认运行时版本 → 确认兼容性 → App 内安装 → 生效验证（**侧边栏 → 插件页**看「已安装 + `v0.9.3`」，**设置 → 内置插件 → 插件列表**看「已启用 + 运行中」，辅以 bundle installed+enabled / loader 行 fiber active / 插件总数变化）→ 功能验证（12 个 `scout_*` 工具即时注入、`scout_start` + `scout_report` 真实调用、`/scout status` 输出带版本）——并写明它与现有 CLI 门禁（Lane C：`npm run test:profile` 的六步链）的差异、自动化门禁为什么覆盖不到 Electron 独占 profile、每条 lane 的触发时机，以及一条**如实标注的残差**：GUI 两页只做过源码取证 + profile 组合实测，**没有 GUI 活体验证**，判据标为「待人工点一次确认」。仓库内文档，不在 npm 包内。
- **安装评审原件入库**：`docs/dsh-scout-install-ux-review.md`（桌面 App 上的完整实测记录），仓库内文档，不在 npm 包内。
- 产品契约的安装 / 分发段落与 README 的新安装模型对齐（桌面 App 为主路径），并把 `compatibility.json` 的手动豁免路径记进契约的兼容性段落。

### Known boundaries

- **桌面 App 的 `desktop` profile 只能由 App 管理**：CLI 对它的 `add` / `list` / `allow-version` 等所有子命令都按 profile 名拒绝。这是 DSH 参数解析层的硬编码判断（`rejectElectronProfile`），不是权限或配置问题；0.9.3 不改 DSH，只在文档里如实说明，并给出**侧边栏 → 插件页**安装与手动豁免两条替代路径。
- **README 版本守卫只覆盖「活的」引用**：历史版本串（实测矩阵里的 `dsh-scout@0.9.2`、路线图条目、发布叙述）按设计不参与断言，所以它防的是「忘改安装串」，不是「历史叙述过期」。

## [0.9.2] - 2026-10-13

**已发布**（2026-10-13）：npm `dsh-scout@0.9.2`（`dist-tags.latest` = `0.9.2`），tarball `https://registry.npmjs.org/dsh-scout/-/dsh-scout-0.9.2.tgz`（**23 个文件**），shasum `bedb4a656709d5d0e77d5f4b410e2173c0b8eb31`，integrity `sha512-UIJOP8KalLqiEBssFB3+sw+cP1+R78nNZzwA/Wg5gT1o/NLOBgWccURdgbqk4fNdJwGKYVyNvbRuy4RZYrusDw==`，带 **Sigstore provenance**（透明日志 `https://search.sigstore.dev/?logIndex=3244828180`），由 GitHub Actions 以 `npm publish --provenance --access public` 发布；git tag `v0.9.2`（annotated，指向 `64138a0`）与 GitHub Release `v0.9.2`（附件 `dsh-scout-0.9.2.tgz`，130,691 B）同批创建；发布 workflow run `38406696598` success（16m59s：四版本 release gate → `pnpm pack` → npm publish → GitHub Release）。发布前验收：`npm test` **118/118**、`test:profile` PASS（六步真实宿主链）、`pnpm pack --dry-run` 干净、`env -u DSH_BIN npm run check:release` **4/4 PASS**；独立验证 [verification-0.9.2.md](docs/verification-0.9.2.md)（仓库文档，不在 npm 包内）判定 **GO**，无新缺陷。

0.9.2 是 0.9.1 的收口版本：把 0.9.1 验证报告点名的最大盲区（**U11**）补成真实宿主门禁，清掉三轮独立验证留下的文档税，并关闭 0.9.1 的两个已知边界（**D10**、**O10**）。

### Added

- **真实宿主端到端门禁（关闭 U11）**：`scripts/profile-smoke.mjs` 从「单进程、两个工具调用」扩展为**六步场景链**，在最多六个真实宿主进程里依次跑：创建（`scout_start` + `scout_add_source` + `scout_add_claim`）→ 导出（绝对 `targetDir`、6 个文件、完成标记 `complete: true`）→ 冷重启（同一 `DSH_HOME`/profile 的第二个进程）→ 惰性回填（不 `scout_import`，断言决策不变并落 `case_rehydrated`）→ 跨语言导入（`en` profile 导入 zh 导出，报告与 `report.md` 的 CJK = 0）→ 卸载（无 registry 残留）。另加两条**完成标记负向对照**：删掉 `export.complete.json`、把标记改成 `complete: false`，两者都必须拒绝回填——证明第 4 步真的在读标记，而不是恰好命中别的东西。全量约 16 秒（M 系列 Mac、pnpm store 已热），可用 `DSH_SCOUT_SMOKE_SKIP_CROSS_LANGUAGE` / `DSH_SCOUT_SMOKE_SKIP_REHYDRATION_CONTROL` 走 PR 快速路径，跳过会在 PASS 行如实报为**覆盖降级**、不静默。**四版本矩阵在扩展后的门禁下 4/4 通过**（`0.1.0-rc.6` / `0.1.2-rc.1` / `0.2.0-rc.2` / `0.2.1-alpha.2`）；「已覆盖 / 仍未覆盖」两栏写在脚本头部注释里（仍未覆盖：真实 LLM / agent loop 与 approval 策略、相对路径、`autoPersist`、真实进程中断、其余 6 个工具仅断言注册）。

### Changed

- **精选面试问题改为按下标逐条对齐**（关闭 0.9.1 的「整组 all-or-nothing」边界，即 D10）：长度与出厂数组相同时，逐个下标比较——该下标仍是出厂默认的条目替换为本部署语言的同下标默认值，**用户改过的那条保持原样**；长度与出厂数组不同时，整组视为用户自撰、原样保留。判定依据是「是否等于该下标的出厂默认」，不是编辑历史：把某条改回出厂原文，那条会被对齐。**默认行为对未编辑场景零变化**——整组未被编辑时，对齐结果与 0.9.1 逐条相同；`zh-CN` 部署对既有 case 仍是 no-op（`case.json` 的 `decisionObjective` / `interviewQuestions` / `role.fitQuestion` 三个字段逐字段不变）。
- **`@deepseek-ai/schemastery` 由 `^3.18.2` 对齐到 `~3.18.4`**：宿主系列锁 `~3.18.4`，而 `^` 允许解析到 `3.19.x`，存在静默行为漂移；`Config` 的身份识别走全局符号，跨版本不会认错，这次只是把版本面收齐。`peerDependencies` 与 `engines.dsh` 范围**没有变化**。

### Fixed

- **render 整串上限改为由省略号长度推导**（原 O10）：0.9.1 的裁切预算是固定余量 `MAX_RENDER_BYTES - 8`（1016 B）——裁到 ≤1015 B 再追加 3 B 省略号，含省略号的**精确上界是 1018 B**（实测最坏 1018 B），距 1024 B 预算余 **6 B**；余量只剩 1 B（调用点写 `MAX_RENDER_BYTES - 1`）时上界变成 1025 B，就会越界。现在省略号自身的 UTF-8 长度先从预算里扣掉、再按码元裁切，整串（含省略号）**不超过 1024 B**；对抗性测试把 ASCII 输入推到整整 1024 B，并对 CJK 与 emoji（代理对、UTF-8 变长）断言不超过预算。

### Docs

- **`case.json.language` 的语义**：它是**本部署的渲染语言**，不是文件内容的语言；手工改写的外来文件不做自洽性校正。
- **`alignCaseDefaults` 的生效范围**：只在 `decide` 路径生效——重算决策的工具调用与缓存未命中时的惰性回填经过它（回填由**第一个访问该 case 的工具调用**触发，所以冷启动后即使只调 `scout_report` 也可能带上一次对齐），只创建案例的 `scout_start` 不经过；直接读磁盘 `case.json`、从不经过插件的第三方工具看不到对齐。
- **导出标记的两处细节**：`eventCount` 在导出中断时描述的是**失败的那次尝试**期望的事件数，与磁盘 `events.jsonl` 行数可能不同，读取方以 `complete` 为准；标记里的 `files` 只列 **5 个数据文件**，而 `scout_export` 返回值里的 `files` 是 **6 个名字**（五个数据文件 + 标记自身）——同名不同义，两者都正确。
- **新增门禁发现记录**：`docs/dsh-scout-0.9.2-gate-findings.md` 记录 F2 暴露的 G1（见下），并附最小复现脚本 `scripts/repro-decision-reason-drift.mjs`——两者都是仓库内文档 / 诊断件，**不在 npm 包内**，也不进测试套件。

### Known boundaries

- **G1 · 冷启动回填会重写决策理由的措辞（0.9.2 有意不修，推迟 0.10.0）**：对「`scout_start` 之后从未发生会重算决策的调用」就导出、冷启动（或 `scout_import`）的案例，回填路径会重跑决策，把 `decisionReason` 由初始文案 `defaults.initialDecisionReason` 换成 `decisionReasons.identity`，并补上 `decisionReasonCode`；**`decision`（`VERIFY`）不变**，证据账本 / 覆盖率 / 面试问题 / `caseId` 都不受影响。触发窗口比「一次写操作都没有」略大：会重算决策的是 `scout_add_claim` / `scout_ingest` / `scout_search` / `scout_verify_identity` / `scout_verify_claim` / `scout_import`；只登记来源的 `scout_add_source` 在同一进程内不重算决策，但冷启动后第一次访问该 case 的工具调用（含 `scout_report` / `scout_add_source`）会先走惰性回填 → `decide`，所以「创建后只登记过来源、然后导出并重启」的案例同样会看到措辞变化。0.9.2 不修的两个理由：正确修法会改动 0.9.0/0.9.1 冻结的全新案例首屏文案基线；且把「重启前后理由必须一致」写成断言会违反本项目「测试套件里断言缺陷存在的用例数为 0」的硬规矩。复现步骤、代码路径与 0.10.0 的候选修法见 [0.9.2 门禁发现](docs/dsh-scout-0.9.2-gate-findings.md)。

## [0.9.1] - 2026-10-12

0.9.1 是本地迭代版本（不发 npm、不推远端、不打 tag）。主题不是加功能，而是把 0.9.0 已经写好的能力接到 DSH 正确的接缝上：**插件在真实 DSH 里要表现正确、便宜、可解释**。

### Added

- **`/scout` 命令**：注册 `ctx.commands.register({ name: 'scout', … })`，提供 `status` / `questions` / `report` / `export` 四个子动作（用法：`/scout status <caseId> | /scout questions <caseId> | /scout report <caseId> | /scout export <caseId> [targetDir]`）；宿主在处理前后自动落 `command/run` + `command/done` 事件（这两个名字都在宿主已知事件词表内，因此会话可重建）。
- **`scout` Skill**：由插件直接注册（`ctx.skills.register`，不需要落文件、不需要 client bundle），内含标准尽调工作流（start → search/ingest → claim → verify_identity → report → questions）与四条证据纪律。插件卸载时条目随 disposer 消失。
- **`language: 'zh-CN' | 'en'` 配置**（默认 `zh-CN`）：控制报告、面试问题、对比报告，以及 `scout_ingest` 采集草稿自动写入的说明文字（`confidenceNote` / `nextAction`）的语言；它还会对齐案例自带、**仍是出厂默认**的文案，但判定粒度不同——`decisionObjective` / `role.fitQuestion` 是**逐字段**（该字段仍是出厂默认即对齐），精选面试问题在 0.9.1 是**整组 all-or-nothing**（整组逐项未被编辑才对齐；改过任意一条则整组保留创建语言，`en` 报告此时仍含约 79 个 CJK 字符），**0.9.2 起改为按下标逐条**：长度与出厂数组相同时逐条替换，用户改过的那条保持原样，长度不同则整组原样保留（见 `[0.9.2]`）。**用户编辑过的文案保持原样**；与案例自带语言相同时是 no-op，默认值对既有用户零变化。
- **报告新增 `## Coverage` 调查覆盖度区块**：对全部 11 个调查维度给出「已核验 / 待核验 / 未调查」计数，并单列未调查维度；`scout_questions` 会优先为未调查维度生成问题。
- **导出完成标记 `export.complete.json`**：内容形如 `{ schemaVersion, caseId, complete, files, eventCount }`；写入时**先置 `complete: false`，五个数据文件全部落盘后再改写为 `complete: true`**——所以陈旧标记不会为半份导出宣称完整（覆盖写场景下，上一次成功导出的标记会在新文件写入前先被降级）。**`eventCount` 只有在 `complete: true` 时才与 `events.jsonl` 的行数一致**；导出中断时它记录的是那次失败尝试期望的事件数，请以 `complete` 为准（读取方不要只比较 `eventCount`）。标记里的 `files` 只列**五个数据文件**，而 `scout_export` 返回值里的 `files` 是这次调用写出的**六个名字**（五个数据文件 + 标记自身）——同名不同义，两者都正确。
- **惰性回填仅限完整导出**：缓存未命中时，只有当 `<scoutDir>/<caseId>/` 的完成标记为 `complete: true` 时才读回案例并追加 `case_rehydrated` 事件；**0.9.0 的旧导出没有完成标记，不会被自动回填**，需用 `scout_import` 显式恢复；错误信息会提示可用的 caseId / 建议 `scout_import`。
- **分发契约字段**：`engines.dsh`（`>=0.1.0-rc.6 <0.3.0-0`）、`dsh.manifestVersion: 1`、`locale/en.json` + `locale/zh.json`（已写进 `exports`，否则会被 ESM resolver 静默忽略）、包内 `icon`。
- **本 CHANGELOG**。

### Changed

- **工具输出契约**：变更类工具（8 个，含 `scout_import`）不再回吐整份 case JSON。每次调用返回结构化对象 `value`（决策、计数、本次增量、下一步，以及变更类工具在 `autoPersist` 路径真正尝试过落盘时的 `persist`）加上 **< 1KB 的紧凑 `render`**；全量数据仍由 `scout_report`（Markdown 报告）与 `scout_export`（五文件）提供。`scout_export` 不带 `persist` 键，用顶层 `persisted` / `complete` / `error` 表达落盘结果。工具名与语义不变。
- **`scout_export` 返回解析后的绝对路径**（`targetDir`）：此前返回的是相对字符串，用户无从知道文件写到了哪。
- **重复 URL 不再产生重复来源**：`scout_ingest` / `scout_search` 按规范化 URL 复用已登记来源，避免同一 URL 搜两次就稀释报告里的「关键证据」配额。

### Fixed

- **`autoPersist` 失败不再静默**：返回值带 `persist.persisted = false` + `persist.error`，模型与用户能直接看到这次没有落盘；落盘失败时**不产生** `case_exported` 事件，磁盘上的 `events.jsonl` 不会声称一次并未完成的导出。
- **导出顺序统一为「先记事件、后写文件」**：`scout_export` 此前先写文件后记事件，导致磁盘上的 `events.jsonl` 永远不含本次导出的事件，与 `autoPersist` 路径产出不同的事件流；现在两条路径一致，「导出 → 导入 → 再导出」的事件序列稳定。
- **`fs` / `web` 改为调用时解析**：不再在 `apply()` 时用 `ctx.get()` 快照服务。此前能工作只是因为真实 profile 里 `dsh-scout` 恰好排在 `fs` / `web` 之后；行序变化、只装部分 bundle、会话级服务覆盖时，服务其实存在而插件会一直报 "service unavailable"。
- **写盘转发 `exec.signal`**：`scout_export` 的写盘可被取消。
- **`scout_import` 如实报告导出完整性**：它读完成标记的 `complete` **字段**（不是「标记文件是否存在」）。没有标记的旧导出、或标记为 `complete: false` 的导出，只要五个数据文件都已落盘仍可导入，但返回 `complete: false`，由调用方决定是否信任该快照（五个数据文件缺任何一个，例如在写 `claims.json` 时中断的全新导出，仍是硬失败）。
- **导出路径以会话 cwd 为基准**：`scoutDir` 的相对路径不再落到 DSH 进程的当前目录。
- **`scout` Skill 补上必填的 `source`**：`SkillRegistration` 只把 `invocation` / `provider` 变成可选，`source` 仍是非可选字段，而注册表只为 `provider` 补默认值。此前注册**不会报错**（`validateRuntimeSkill` 不校验 `source`），模型侧技能目录也不受影响（只含 name/description），但 `ctx.skills.list()` 返回的 `SkillSummary` 违反其自身声明的非可选字段——`source` 读回 `undefined`。现注册为 `source: 'runtime'`；真实宿主实测由 `{"name":"scout","provider":"runtime"}` 变为 `{"name":"scout","source":"runtime","provider":"runtime"}`。
- **`@deepseek-ai/dsh-tools` 不再标为 optional peer**：它是构建产物 `dist/index.js` 里真实的运行时 `import`（`@deepseek-ai/cordis` 只有类型导入、会被擦除，故保持 optional）。这**不影响** DSH 的兼容门禁（`evaluatePluginCompatibility` 只读 `peerDependencies`，无视 `peerDependenciesMeta`），只是让安装期信号与真实依赖关系一致。

### Note

- **四版本真实矩阵已跑通**：0.9.1 候选 tarball 在 `0.1.0-rc.6` / `0.1.2-rc.1` / `0.2.0-rc.2` / `0.2.1-alpha.2` 四个**精确版本**上通过安装、冷启动、工具挂载、真实工具调用门禁（含 `signal` 字段与 `output.schema` 校验）与卸载；四个 binary 均从 npm 真实取用（非本机 DSH），`npm run check:release` 实测输出 `dsh-scout release gate: PASS (4 DSH versions, >=0.1.0-rc.6 <0.3.0-0)`。超出声明范围（如 `0.3.0-alpha.1`）仍按预期不满足。
- **核对版本范围请带 `includePrerelease`**：`engines.dsh` / peer 的 `>=0.1.0-rc.6 <0.3.0-0` 在**默认 semver 语义**下会被判为**不满足** `0.1.2-rc.1`、`0.2.0-rc.2`、`0.2.1-alpha.2`——这是 node-semver 的预发布规则：预发布版本只被「同 major.minor.patch 元组且带预发布」的比较器接受。DSH 的检查带 `{ includePrerelease: true }`（`dsh-app-boot/lib/index.js:300`），在该标志下四个实测版本全部满足，`0.3.0-alpha.1` 正确不满足。semver 7.8.5 实测：`0.1.0-rc.6` plain=true / incl=true；`0.1.2-rc.1`、`0.2.0-rc.2`、`0.2.1-alpha.2` plain=false / incl=true；`0.3.0-alpha.1` plain=false / incl=false。**以 DSH 的判定为准。**

### Not in this release（本轮明确不做）

诚实列出边界，避免把「没做」读成「已支持」：

- **client 面板**（case 看板 / 浮层卡片）：要注册 client 的 `tool.call.toolview` / `shell.overlay` slot，需要 `dsh.client` + client bundle + 双 tsc program + HMR 验证——这是一个完整 feature release 的工作量，不是 patch。
- **自造 session event**（把 case 状态写进会话日志）：在 DSH 0.2.0-rc.2 上走不通，是红线。`Session.append()` 无法写入 `ignorable`，而持久化读路径拒绝任何不在 `KNOWN_SESSION_EVENT_TYPES` 内且非 ignorable 的事件类型，自造事件会导致**插件自己写的会话在重启 / 恢复时无法重建**。详见[产品契约 §5.1](docs/dsh-scout-product-contract.md)。
- **`ctx.storageDomain` 持久化重写**：这是 DSH 原生的正确接缝，但要引入 domain schema、生命周期与迁移策略，并改变现在的 owner 语义（按 `SessionId` 分桶）。0.9.1 先用「文件惰性回填」解决大部分痛感，重写排到 0.10.0。
- **评分 / 排名 / 批量对比扩展**：产品契约 §6 非目标，保持边界。
- **`@deepseek-ai/schemastery` 版本对齐**（`^3.18.2` → 宿主系列的 `~3.18.4`）：本轮明确不做。
- **`presentationMeta` 载荷**：没有 client 消费者时没有可见收益，与 client 面板一起在 0.10.0 落地。
- **npm 发布 / git tag**：本轮只做本地交付。

### Known boundaries

刻意保留的行为边界（不是待修缺陷，但读文档的人需要知道）：

- **精选面试问题整组对齐**（0.9.1 的边界；0.9.2 起改为**按下标逐条**对齐，见 `[0.9.2]` Changed）：0.9.1 采用 **all-or-nothing** 判定——整组逐项都仍是出厂默认时才对齐到部署语言；用户改过其中任意一条，整组保留创建语言（其余未编辑的条目也不会逐条转换），`en` 部署的报告此时仍含约 79 个 CJK 字符。这是当时有意保守（不猜用户意图）。
- **惰性回填只认完整导出**：只有完成标记 `complete: true` 的导出才会在缓存未命中时自动回填；0.9.0 的旧导出没有该标记，不会被自动恢复，需用 `scout_import` 显式导入。
- **`case.json.language` 是渲染语言、不是内容语言**：案例对齐只按这个标签判定，**不校验标签与内容是否自洽**；手工把 `language` 改成与内容不符的值再导入时，插件会按「语言相同」提前返回、不做校正。正常导出 / 导入 / 升级路径不受影响（0.9.0 旧导出的 `language` 恒为 `zh-CN`，与其内容一致）。
- **对齐只在 `decide` 路径生效**：它随决策重算运行（`scout_add_claim` / `scout_ingest` / `scout_search` / `scout_verify_identity` / `scout_verify_claim` / `scout_import`）与缓存未命中时的惰性回填运行（回填由第一个访问该 case 的工具调用触发，所以冷启动后即使只调 `scout_report` 也可能带上一次对齐），对齐结果随之落到内存 case 与之后的导出；只创建案例的 `scout_start` 不经过它。直接读磁盘 `case.json`、从不经过插件的第三方工具看不到对齐。

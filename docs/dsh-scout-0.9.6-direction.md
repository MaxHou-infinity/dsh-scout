# dsh-scout 0.9.6 方向设计：最新宿主认证与可复现的导出

状态：已实现、合并并发布（npm 0.9.6 已上线）
基线：`main@9bc025f`（0.9.5 的发布事实与阻塞记录之后）
目标版本：0.9.6
日期：2026-12-14

## 1. 为什么是 0.9.6

0.9.5 已经通过 DSH `0.3.0-rc.1` 的真实宿主门禁，并把范围声明为
`>=0.1.0-rc.6 <0.4.0-0`。截至本版定义时，npm `latest` 与桌面 App 运行时
都已前进到 **DSH `0.3.0-rc.2`**；两者的升级指南只有 CUA 清理一项，不涉及
本插件使用的工具、命令或 Skill 接缝。但项目还留着三处没有合上的口子：

1. **最新宿主没有被写进门禁的“已验证”面**：`devDependencies` 还钉在
   `@deepseek-ai/dsh-tools@0.3.0-rc.1`，`profile-smoke` 的默认运行时还是
   rc.1，`check:release` 的精确版本矩阵也没有 rc.2。用户在最新版上即使
   能装，也不存在一条当前源码对当前宿主的真实重跑记录。
2. **0.9.2 就记录在案的 G1 仍然存在**：刚创建的案例用一句“尚未开始核验”
   的初始文案；同一份档案经过冷启动回填或同语言导入后，理由变成规范文案
   并补出 `decisionReasonCode`。`decision` 没变，但同一份持久化档案在
   两个进程里不是同一份内容。这是可复现性缺陷，不是文案偏好。
3. **0.9.5 的 SHA-256 清单只活在工具返回值里**：`scout_export` 返回了
   `manifest`，却没有把它写进导出的任何文件。工具结果一离开上下文，磁盘
   上的六份数据文件就没有可独立核对的锚点，“可在离开插件后独立校验”仍
   依赖调用方自己另存清单。

0.9.6 不开启 client 面板或 `storageDomain` 重写，也不新增工具；它只把
“当前宿主可验证”“决策理由跨进程可复现”“导出在磁盘上自证完整”三件事
做实。

## 2. 版本目标（一句话）

> 在最新 DSH `0.3.0-rc.2` 上重新走完整真实宿主链，让同一案例在创建、
> 导出、冷启动回填之间保持逐字段一致，并让导出目录本身携带可离线核对的
> SHA-256 清单。

## 3. 修复（Fix）

### F1 · DSH 0.3.0-rc.2 对齐与认证（P0）

- `@deepseek-ai/dsh-tools` 开发依赖对齐 `0.3.0-rc.2`；声明的
  `engines.dsh` 与工具 peer 范围保持 `>=0.1.0-rc.6 <0.4.0-0`，不缩窄旧版
  回归面。
- `scripts/profile-smoke.mjs` 的默认 `DSH_VERSION` 改成 `0.3.0-rc.2`；
  `scripts/check-release.mjs` 的默认矩阵追加这个精确版本（6 个版本）。
- `tests/package.test.mjs` 锁定开发依赖版本；README / 安装 checklist 中
  的“当前桌面运行时”与版本矩阵更新为 rc.2。
- 兼容边界保留：`engines.node` 仍是本插件自己支持的最低 Node 版本；
  DSH 0.3 的 Node `^24.22.3 || >=26.13.1` 要求由宿主安装承担，不拿来
  缩窄仍声明支持的旧版 DSH 用户。

**验收**：`DSH_VERSION=0.3.0-rc.2 npm run test:profile` PASS；
`npm run check:release` 的六版本矩阵全部 PASS。

### F2 · G1 关闭：决策理由在创建时就是规范值

- `createCase()` 改为产出与 `decideCase()` 同一套规范决策（理由 +
  `decisionReasonCode`）；`defaults.initialDecisionReason` 不再被任何内建路径读取，
  只保留为值为规范理由的 `@deprecated` 别名，避免破坏公开 `ScoutStrings` 类型消费者。
- `scout_start` 的模型可见理由从「尚未完成公司主体和岗位授权核验。」变成
  「公司主体仍未核验，不能直接推进。」（en 文案同步）；`decision` 仍是
  `VERIFY`，不改变判定规则。
- 真实宿主门禁新增冻结断言：`scout_report` 的 `decision` 与
  `decisionReason` 在导出、冷启动回填后逐字相同，导出的 `case.json`
  带有 `decisionReasonCode: "identity"`。
- 历史五文件导出（没有 `decisionReasonCode`、没有新 `report.json`）仍可
  被 `scout_import` 读入；首次重算时补上规范值。

**验收**：`createCase()` 与 `decideCase(createCase())` 的决策字段相等；
同语言导入一个裸 `scout_start` 案例不再移动任何 case 字段；真实宿主
门禁重启前后理由与 code 一致。

### F3 · 完成标记内持久化导出完整性清单

- `export.complete.json` 的最终（`complete: true`）版本新增：

  ```json
  "integrity": {
    "algorithm": "sha256",
    "files": [{ "name": "case.json", "bytes": 123, "sha256": "…" }, "… 共六个 …"],
    "totalBytes": 456
  }
  ```

  清单只覆盖六个数据文件；完成标记本身不能哈希自己，作为信任锚点存在。
  `complete: false` 的过渡标记不写 `integrity`，避免为半份导出宣称完整。
- `scout_export` 的返回值不变：`manifest` 仍含本次写出的七个文件（六个
  数据文件 + 标记自身），`totalBytes` 是七项之和。文档会明确两种清单的
  区别，不混用。
- `scout_import` 与惰性回填的完成判定不变（仍只看 `complete`），因此旧
  0.9.1–0.9.5 导出不因缺少 `integrity` 而失效。
- 真实宿主门禁在 STEP 2 从磁盘读取标记，对六个文件逐一重算 SHA-256 与
  字节数并断言相等；单元测试 / 验收脚本同样覆盖。

**验收**：`export.complete.json` 中存在六个条目的 `integrity.files`，逐项
与磁盘文件字节一致；篡改任一数据文件后重算值不再等于标记值。

## 4. 不做（本版非目标）

- 不新增工具、命令、Skill 或 client 入口；仍是 host-only。
- 不做 `ctx.storageDomain`、client 面板、`presentationMeta`（留给 0.10.0）。
- 不改变 `PROCEED` / `VERIFY` / `STOP` 判定规则与必需维度要求。
- 不改变六文件导出集合与 `report.json` schema；不强制旧导出升级。
- 不把 npm 凭证问题掩盖为“已发布”：发布事实仍以真实 npm/GitHub 状态为准。

## 5. 验证计划

1. `npm test`：新增创建即规范决策、G1 导入不漂移、完成标记完整性清单的
   断言，更新与 0.9.5 初始文案绑定的旧断言。
2. `npm run test:acceptance`：更新版本与当前语言理由期望，确认导出
   `report.json`、六文件与挂载可读性不受影响。
3. `DSH_VERSION=0.3.0-rc.2 npm run test:profile`：真实宿主六步链 + 标记
   负向对照 + 理由稳定 + 磁盘 SHA-256 校验。
4. `npm run check:release`：六个精确 DSH 版本矩阵与打包内容。
5. `pnpm pack --dry-run`、README 活版本引用守卫、`git diff --check`。
6. 发布：合并到 `main`，打 `v0.9.6`，检查 release workflow 与 GitHub
   Release 附件；若 npm 仍被凭证拒绝，如实记录并保留可安装的 GitHub
   Release tarball 作为交付物。

## 6. 发布清单

- [x] `package.json` / `PLUGIN_VERSION` / 测试里的 release literal → `0.9.6`
- [x] devDeps、smoke 默认版本、兼容矩阵 → `0.3.0-rc.2`
- [x] G1 修复 + 历史导入兼容 + 门禁正向断言
- [x] 完成标记 `integrity` + 测试 / 门禁 / 文档
- [x] 单测、验收、真实宿主、六版本 `check:release`、打包 dry run
- [x] 分支提交、合并 `main`、推送；打 tag `v0.9.6`
- [x] GitHub Release 与 npm 发布结果回填到 CHANGELOG / README
- [x] 最终交付摘要（版本、验证计数、链接、剩余风险）

### 执行结果（2026-12-14）

- 单测 167/167、验收 17/17、`pnpm pack --dry-run` PASS；真实宿主 `0.3.0-rc.2` 与旧版 `0.1.0-rc.6`（Node 24.22.3 + npm 11.21.3）均 PASS。
- PR #2 的 CI run `49321581077`（head `b9d5e2a`）与合并后 main CI run `49324135887`（merge commit `91478f6`）均 success：`dsh-scout release gate: PASS (6 DSH versions, >=0.1.0-rc.6 <0.4.0-0)`。
- 合并提交 `91478f6`；annotated tag `v0.9.6` 指向该提交；GitHub Release `v0.9.6` 已创建，附件 `dsh-scout-0.9.6.tgz`（226,266 B，SHA-256 `c5d3e48707cfb13c51013e43753afd2d6888a23e631bbbf45320416e12b9e7c4`）。
- release workflow `49324218426` 的六版本门禁与 `pnpm pack` 通过；attempt 1 的 `Publish to npm` 以 `E404`（旧 token）失败，换新 token 后的 attempt 2 以 `EOTP`（账号 2FA）失败。随后以浏览器 OTP 认证的本地 `npm publish` 补发成功：`dsh-scout@0.9.6` 于 `2026-12-15T00:45:41Z` 上线，`dist-tags.latest` = `0.9.6`，28 个文件，tarball 226,266 B，shasum `f8effc9a9aeb2f14997c9c6f34e99ec04d6a74d8`，integrity `sha512-aeSroMYNdpixC062zOwZvbpYwT7OMi8FKdQ41x5pkLaTfO+ppnyHKcodh7ecPg3eD7D7osNoHUx95snz7IgWYQ==`。本次补发不带 Sigstore provenance。发布后已通过 `npm trust github` 为 `release.yml` 配置 npm Trusted Publisher，并把 workflow 切换到 OIDC；下一版首次实测。

## 7. 风险与边界

- **理由文案是显式的模型可见变更**：0.9.6 的首次报告不再是旧的“尚未完成
  公司主体和岗位授权核验。”；这是为跨进程可复现性付出的唯一文案变化。
- **完整性清单只证明字节未被改动，不证明内容为真**：它不能替代来源证据
  质量或人工复核；标记本身仍是信任锚点，若攻击者同时改写文件与标记，
  仍可重新生成一致哈希。
- **旧导出没有 integrity**：仍可导入；只有 0.9.6 起的新导出能自带清单。
- **最新版认证是精确版本集合，不是范围承诺的替代**：`<0.4.0-0` 的语义
  范围仍需要夜间 channel 与未来版本实测。

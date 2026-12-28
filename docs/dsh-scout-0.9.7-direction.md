# dsh-scout 0.9.7 — DSH 0.4 兼容性修复

状态：已发布（2026-12-28）。

## 问题

2026-12-27 的夜间兼容检查（run `52183423094`）三个渠道全部失败：

- `latest` 与 `next` 解析到 `@deepseek-ai/dsh@0.4.0-rc.1`；
- `alpha` 解析到 `@deepseek-ai/dsh@0.4.0-alpha.3`；
- 三个作业的构建与单测都通过，失败都在 `npm run test:profile` 的 profile 安装阶段：

```text
dsh: installation rejected: Plugin dsh-scout@0.9.6 is incompatible with dsh 0.4.0-rc.1:
requirements {"engines.dsh":">=0.1.0-rc.6 <0.4.0-0"}
```

根因是兼容声明过期：`engines.dsh` 的上界 `<0.4.0-0` 在 `includePrerelease: true` 下排除了整个 0.4.0 预发布线。0.9.6 的插件代码并没有被调用到。

## 修复

- `engines.dsh` 与 `peerDependencies['@deepseek-ai/dsh-tools']`：`>=0.1.0-rc.6 <0.4.0-0` → `>=0.1.0-rc.6 <0.5.0-0`，保留 `0.1.0-rc.6` 下界与 0.4 预发布线的匹配（`<0.5.0-0` 排除 0.5.0 及之后的预发布）。
- 开发依赖对齐 `0.4.0-rc.1` 宿主：`@deepseek-ai/dsh-tools@0.4.0-rc.1`、`@deepseek-ai/cordis@4.3.0`、`@deepseek-ai/schemastery@~3.21.0`；`pnpm-workspace.yaml` 的 `minimumReleaseAgeExclude` 同步。
- `scripts/profile-smoke.mjs` 默认 `DSH_VERSION` 改为 `0.4.0-rc.1`；`scripts/check-release.mjs` 的精确版本矩阵加入 `0.4.0-rc.1`，成为七版本矩阵。
- 版本升到 `0.9.7`（`package.json`、`src/index.ts` 的 `PLUGIN_VERSION`、测试与 README 活版本引用同步）。

DSH 0.3.0-rc.2 → 0.4.0-rc.1 的升级指南（已读本机 `0.4.0-rc.1` 的 `docs/upgrade-guide/README.md`）没有触及本插件使用的接口：`ctx.tools.register` / `defineTool`、`ctx.get('fs')`、`ctx.appExit`、`ctx.effect`。`v0.4.0-alpha.1` 到 `v0.4.0-alpha.3` 的条目分别是 agent carrier、auxiliary model、compaction、cordis 服务键/监听选项、jobs、web client slots、workspace 存储、schedule 存储、LLM map 声明等；本插件都不使用。`v0.3.0-rc.2`–`v0.3.0-rc.4` 的条目涉及 agent factory、compaction、credentials、CUA、forge、session persistence、tool-registry 选择器等，也与本插件的 13 个工具定义无关。因此插件源码只改版本常量，不改 API 用法。

## 验证

- `DSH_VERSION=0.4.0-rc.1 npm run test:profile`：PASS（真实宿主六步链：创建/导出/冷重启/惰性回填/跨语言导入/卸载 + 完成标记缺失与 `complete:false` 负向对照 + 输出 schema 负向对照；13 个工具挂载）。
- `DSH_VERSION=0.4.0-alpha.3 npm run test:profile`：PASS。
- `npm test`：167/167；`npm run test:acceptance`：17/17；`npm run check:release`（七版本矩阵）：PASS；`pnpm pack --dry-run`：PASS。
- 发布：npm `dsh-scout@0.9.7`（`dist-tags.latest` = `0.9.7`，28 个文件，unpacked 814,102 B，shasum `1f598feb52ecdecbbd2aeb992d2619938f876620`，integrity `sha512-+5vYrevU6FSWeo0YvnJCkRe4pc5mgOi8/Be8yEiHXd+wY00GptMfULZL85+kYudMgQljoKfBqNc7rNpAwsSb6A==`，带 Sigstore provenance）；release workflow run `52199821396` attempt 2 success（attempt 1 因 trusted publisher 配置过期报 `ENEEDAUTH`，重建配置后成功）；GitHub Release `v0.9.7` 附件 `dsh-scout-0.9.7.tgz`（229,866 B，SHA-256 `026f8b149d5011bc7c985d2e1911738873a58b88304dd9b39e1598d78640204d`），annotated tag 指向提交 `9a9b380`。

## 边界

- `0.4.0-rc.1` 是精确版本认证；`<0.5.0-0` 的范围不等于未来所有 0.4.x 自动通过，仍需夜间 channel 检查与实测。
- 六个旧精确宿主（`0.1.0-rc.6` / `0.1.2-rc.1` / `0.2.0-rc.2` / `0.2.1-alpha.2` / `0.3.0-rc.1` / `0.3.0-rc.2`）继续留在发布门禁矩阵中作为兼容范围下界与旧线回归。
- `@deepseek-ai/cordis` peer 保持 `>=4.0.2 <5`，不缩窄旧宿主兼容面。

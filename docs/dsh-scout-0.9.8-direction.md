# dsh-scout 0.9.8 — DSH 0.4.1-alpha.1 写入选项适配

状态：已发布（2026-12-30）。

## 问题

2026-12-30 的夜间兼容检查（run `52643510825`）中，`latest` / `next` 解析到 DSH `0.4.0-rc.2` 并通过，但 `alpha` 解析到 `0.4.1-alpha.1` 后在真实宿主门禁的 `scout_export` 步骤失败：

```text
EXPORT FAILED (.../smoke-case-001): cannot write ".../export.complete.json":
set createMode to an integer from 0o000 through 0o777 and put the write guard in options.expected
```

根因：DSH `0.4.1-alpha.1` 把 `ctx.fs.writeText` 的第三参数从可选的写守卫（`expected`）改为必需的 `FsWriteOptions`：`{ createMode: 0o000..0o777, expected?: ... }`。插件此前传入 `undefined`，旧宿主允许无条件写入，新宿主则直接报 `FS_INVALID_ARGUMENT`。升级指南 `v0.4.0-rc.2/new-text-file-permissions` 已说明写文件的权限位变化，新 `dsh-fs` README 进一步给出 `FsWriteOptions` 契约。

## 修复

- `src/index.ts` 的 `ScoutFs.writeText` 调用现在把 `{ createMode: 0o644 }` 作为第三参数传入（共享工作区文件，与 DSH 文本工具默认一致）。
- 旧宿主（0.1.0-rc.6 至 0.4.0-rc.2）把同一个对象视作可选的 `expected` 守卫；对象没有 `kind` 字段，守卫被忽略，写入仍无条件成功。因此一个调用形态覆盖整个声明范围。
- 版本升到 `0.9.8`（`package.json`、`src/index.ts` 的 `PLUGIN_VERSION`、测试与 README 活版本引用同步）；`engines.dsh` / 工具 peer 范围保持 `>=0.1.0-rc.6 <0.5.0-0`（`0.4.1-alpha.1` 已在范围内，只是运行时契约变化）。
- 开发依赖 `@deepseek-ai/dsh-tools` 对齐最新宿主 `0.4.0-rc.2`；`scripts/profile-smoke.mjs` 默认 `DSH_VERSION` 改为 `0.4.0-rc.2`；`scripts/check-release.mjs` 的矩阵加入 `0.4.0-rc.2` 与 `0.4.1-alpha.1`，成为九版本矩阵。

## 验证

- `DSH_VERSION=0.4.1-alpha.1 npm run test:profile`：PASS（修复前在同一版本复现失败）。
- `DSH_VERSION=0.4.0-rc.2 npm run test:profile`：PASS。
- `npm test`：167/167；`npm run test:acceptance`：17/17；`npm run check:release`（九版本矩阵）：PASS；`pnpm pack --dry-run`：PASS。
- 夜间兼容检查 run `52643510825` 的原始失败为 `alpha` 作业；修复后重新触发的 run `52694385775`：latest / next / alpha 三个作业全部 success。
- 发布：npm `dsh-scout@0.9.8`（`dist-tags.latest` = `0.9.8`，28 个文件，unpacked 821,126 B，shasum `3fddf4ed8b081b3a4284f6a3ed1d22a475aebf7f`，integrity `sha512-99F/gBCPFZZ5KyIQ+3rsZ5ScWEGmeytyyKJi2ClJpVYyPcpl8/sJpqCwbBWp73WWR4l1cgY9OzazwvfoYeVlAg==`，带 Sigstore provenance）；release workflow run `52767706258` attempt 1 success；GitHub Release `v0.9.8` 附件 `dsh-scout-0.9.8.tgz`（231,927 B，SHA-256 `e2d133ed2cc19fbaf53c4cd82c20f62be6f040462335335baa0b88c67e22cb5e`），annotated tag 指向提交 `31a4614`。

## 边界

- `0.4.1-alpha.1` 是精确版本认证；`<0.5.0-0` 的范围不等于未来所有 0.4.x 自动通过，仍需夜间 channel 检查与实测。
- 导出始终无条件写文件，未使用 `FsWriteOptions.expected` 守卫；替换已有文件时宿主保留其原权限位，`createMode` 只作用于新文件。
- 与 0.9.7 相同，插件源码仍不依赖 0.4.0-rc.2 / 0.4.1-alpha.1 的新类型，只依赖 `ctx.fs` 的最小结构化接口。

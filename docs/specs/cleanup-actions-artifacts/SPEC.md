# Release 成功后清理 Actions Artifacts

> 本主题合同已被 `Successor` 指定的后继文档取代；本文保留历史契约，实现事实见 `./IMPLEMENTATION.md`，演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- `Release` workflow 会产生多份 Actions Artifacts（如 `web-dist-*`、`binaries-*-*`）用于跨 job 传递构建产物；workflow 结束后按默认保留期留存，持续占用 Actions 存储。
- 除显式上传的 artifacts 外，`docker/build-push-action` 在生成 build summary 时也会导出并上传 `.dockerbuild` build record artifact（见 run `21346306876` 的 `IvanLi-CN~dockrev~IZ5OVR.dockerbuild`）。

## 目标 / 非目标

### Goals

- 在 `Release` workflow 成功完成后，自动清理本次 workflow run 产生的 Actions Artifacts，减少长期存储占用。
- 保持对外交付物不受影响：GitHub Release Assets 与 GHCR 镜像不因清理而变化或丢失。
- 失败场景保留调试能力，保留范围与保留期口径清晰且可配置。

### Non-goals

- 不清理/压缩 GitHub Actions cache（`actions/cache` 或 buildx `type=gha` cache）。
- 不改变 build/发布主流程，仍以 artifacts 作为 job 之间的传递机制。

## 范围（Scope）

### In scope

- 调整 `.github/workflows/release.yml`：为所有 `actions/upload-artifact@v4` 步骤设置明确的 `retention-days` 作为兜底。
- 新增 cleanup 阶段：发布成功后调用 GitHub API 删除本次 workflow run 的 artifacts（含 `.dockerbuild` build record）。

### Out of scope

- 修改 `.github/workflows/ci-main.yml` 或 PR CI 的 artifact 策略。
- 改变 `docker/build-push-action` 的 build summary 生成逻辑（仅在清理阶段处理其产物）。

## 需求（Requirements）

### MUST

- 当 `Release` workflow 整体 `conclusion=success`：清理该 run 下的所有 Actions Artifacts（含 `web-dist-*`、`binaries-*`、`*.dockerbuild`），且不影响已生成的 GitHub Release Assets 与已推送的 GHCR 镜像。
- 当 `Release` workflow `conclusion!=success`：不做立即删除，保留排障关键 artifacts，并将默认保留期设为最短 `retention-days: 1`。
- 失败路径的关键 artifacts 清单为 `web-dist-${sha}`（若存在）、`binaries-amd64-${sha}`、`binaries-arm64-${sha}`。
- 对无法设置保留期或不需要保留的 artifacts（如 `*.dockerbuild` build record），失败路径也应主动删除，避免长尾存储占用。
- 清理逻辑必须幂等、可重试：artifacts 已不存在时视为成功或可忽略，重跑 cleanup 不得导致 workflow 失败。
- 权限最小化：仅使用 workflow 运行时已授予的 GitHub token 完成清理；清理所需的 Actions artifacts 删除权限必须在 workflow `permissions` 中显式授予。

## 行为规格

- 在 `publish` 完成且 workflow 成功后执行 cleanup，通过 GitHub API 枚举 `github.run_id` 下的 artifacts 并逐个删除。
- 额外设置较短 `retention-days` 作为兜底：即便 cleanup 因 API 失败未执行，也能控制长期存储上限。
- cleanup 必须在发布步骤之后执行，避免过早删除导致后续步骤找不到 artifacts；对 GitHub API 临时失败具备合理重试/容错（短暂重试或可重跑）。

## 验收标准

- Given 触发一次有效发版且 `Release` workflow 成功，When 打开该 workflow run 的 artifacts 列表，Then artifacts 列表为空（0 个 artifacts）。
- Given 同一次发版，When 打开对应 tag 的 GitHub Release 页面，Then Release assets 完整可下载，且不因 artifacts 清理而缺失。
- Given `Release` workflow 失败，When 打开该 workflow run 的 artifacts 列表，Then 仍存在排障关键 artifacts（`web-dist-*` 若存在、`binaries-amd64-*`、`binaries-arm64-*`），保留期为 `retention-days: 1`，且不包含 `*.dockerbuild` build record。

## 验证

- 以真实 `Release` run 验证成功路径与失败路径。
- 已记录的成功路径：`Release` run `21397351262`（tag `0.3.3`）artifacts=0。
- 已记录的失败路径：`Release` run `21396639515` 保留关键 artifacts 且删除 `*.dockerbuild`。
- 已记录的基线：`Release` run `21369236545` 为 `should_release=false`（build/publish/cleanup 均 skipped），因此不作为成功/失败路径证据。

## 参考

- `.github/workflows/release.yml`
- Release run `21346306876`（示例 artifacts：`web-dist-*`、`binaries-*`、`*.dockerbuild`）
- `docs/plan/0014:cleanup-actions-artifacts/PLAN.md`（pending delete approval）

# 解决方案（Solutions）总览

本目录保存可复用的工程经验：排障路径、流程约束和默认做法。它记录“为什么这样做、下次怎么避免”，不替代 `docs/specs/**`（当前有效规范）或 `docs/adr/**`（难逆转的架构决定）。

## 分类

| 目录 | 收录内容 |
| --- | --- |
| `best-practices/` | 可复用默认做法、模式、守卫与约束 |
| `workflow-issues/` | 流程、工具链、CI、review/merge/cleanup 等协作经验 |
| `troubleshooting/` | 症状 -> 根因 -> 修复路径的排障记录 |

当前仓库尚无迁入的 solution 文档；新条目直接按 `docs/solutions/<category>/<slug>.md` 建立。

## Frontmatter 约定

```yaml
---
title: <human title>
module: <repo area or subsystem>
problem_type: <best_practice|workflow_issue|bug|performance|integration|ui|debugging>
component: <component or boundary>
tags:
  - <tag>
status: <active|stale|replaced>
related_specs:
  - docs/specs/<topic>/SPEC.md
---
```

可选字段：`symptoms`、`root_cause`、`resolution_type`、`supersedes`。

规则：

- 不分配 solution ID；路径即身份。
- 没有关联 spec 时 `related_specs: []`。
- `supersedes` 只写在新文档上并列出被替代的旧路径；被替代文档自身标记 `status: replaced` 并指向替代者。

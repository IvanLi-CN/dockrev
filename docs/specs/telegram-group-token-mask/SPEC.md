# Dockrev：Telegram 群组支持与 Bot Token 脱敏改造

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- Settings 页 Telegram 配置当前把 `botToken` 与 `chatId` 都按密文掩码返回（`******`），造成 `chatId` 不可见且 Bot token 的刷新后掩码长度不可控。
- Bot token 输入框当前不是密码输入，不符合敏感信息默认隐藏的交互预期。
- 用户希望保持单 `chatId` 模式下可直接填写群组/频道目标（包含负数群组 ID），并确保后端不回传 Bot token 明文。

## 目标 / 非目标

### Goals

- Telegram 保持单 `chatId` 模式，并支持群组/频道 ID（字符串，不限制负号前缀）。
- 后端 GET `/api/notifications` 不返回 Bot token 明文。
- 前端 Bot token 使用密码输入框，支持眼睛按钮切换显示/隐藏。
- 刷新后若已配置 Bot token，显示固定 16 位圆点掩码（`••••••••••••••••`），不再使用星号。
- `chatId` 明文显示并可编辑。

### Non-goals

- 不做多 `chatId` 批量通知。
- 不重构 Telegram 发送实现（仍使用单目标 `chat_id` 调用）。
- 不新增 Telegram topic/thread/channel 路由字段。

## 范围（Scope）

### In scope

- `crates/dockrev-api/src/api/types.rs`
- `crates/dockrev-api/src/api/mod.rs`
- `crates/dockrev-api/src/api/tests.rs`
- `web/src/api.ts`
- `web/src/pages/SettingsPage.tsx`
- `web/src/App.css`
- `web/src/stories/mocks/dockrevMockApi.ts`

### Out of scope

- `crates/dockrev-api/src/notify.rs` 的消息发送逻辑。
- 其他通知渠道（Email/Webhook/WebPush）的契约改动。

## 接口契约（Contracts）

### GET /api/notifications（Telegram）

- `telegram.botToken`: 不返回真实值（缺省或 `null`）。
- `telegram.botTokenConfigured: boolean`: 标记是否已配置 Bot token。
- `telegram.chatId`: 明文返回。

### PUT /api/notifications（Telegram）

- 保留 Bot token 的 secret merge 语义：未提交新 token 时沿用旧值。
- `chatId` 按普通字段处理（不走 secret merge）。

## 验收标准（Acceptance Criteria）

- Given Telegram 已保存 token，When 刷新设置页，Then Bot token 输入框默认隐藏且显示固定 16 位圆点掩码。
- Given Bot token 输入框，When 点击眼睛按钮，Then 可在明文/密文显示间切换。
- Given 后端 GET `/api/notifications`，When 读取 Telegram，Then `botToken` 不泄露明文且 `botTokenConfigured` 准确。
- Given `chatId` 已配置，When 刷新设置页，Then `chatId` 明文可见。
- Given 未输入新 token 仅改动其他 Telegram 字段，When 保存，Then 原 token 不被覆盖。

## 风险 / 假设

- 风险：旧客户端若依赖 `telegram.botToken="******"` 可能需要兼容适配。
- 假设：固定长度掩码（16 位）不需要暴露真实 token 长度。

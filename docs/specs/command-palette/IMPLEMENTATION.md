# Dockrev：命令面板实现状态

## Implementation

- `commandPalette/types.ts` 定义 `CommandItem = CommandAction | CommandFolder`：叶子命令带 `run`，文件夹命令带 `children`，两者互斥；分组新增"服务与堆栈"。原先预留的 `lifecycle` 分组没有任何命令使用，已连同标签一起删除。
- `commandPalette/match.ts` 提供分词打分、排序与跳过禁用项的键盘移动，均为纯函数。
- `commandPalette/registry.ts` 以 `useSyncExternalStore` 暴露命令快照、查询提供者与开合状态；`registerCommands` 用注册对象身份判断过期清理，避免 StrictMode 摘除新注册。重建时若条目与查询逐项相同，就不更新快照也不通知订阅者：页面因无关状态重渲染并重新注册同一集合时，打开的面板不必重算整份结果并重跑滚动 effect。
- `commandPalette/catalog.ts` 把 `HomepageNavItem[]` 编译成服务/堆栈文件夹树，副作用（导航、站点、剪贴板、意图投递、链接生成）全部由 `CatalogActions` 注入，便于单测。服务动作以 `ServiceActionKey` 建表，行序由 `orderServiceActions()` 计算：固定 `site`/`open` 两行，其余按使用分排序并带冷启动权重。
- `commandPalette/frequency.ts` 保存跨服务的动作使用次数（`localStorage` 键 `dockrev:command-usage`，30 天半衰期，读取时折算），`recordCommandUse` 在命令行真正执行前调用；无 `localStorage` 时退化为内存表，单测可用 `clearCommandUsage()` 复位。读取、记录与冷启动播种都取本 tab 缓存与存储的较新合并（不是缓存本身），否则另一个标签页的记录要等到刷新才影响排序，而写回旧缓存还会抹掉它记下的类别。时间戳非有限的条目（`1e999` 会被解析成 `Infinity`）按损坏丢弃，否则经过时长恒为 0、计数永不衰减。
- `commandPalette/catalogCommands.tsx` 负责按需拉取目录（`getHomepageNav`，60 秒缓存，面板打开时才请求）并绑定真实动作。
- `commandPalette/baseCommands.tsx` 提供外壳命令：五个主导航、八个设置分区、队列工具入口、主题三态与 PWA 控制、按当前路由派生的上下文跳转。
- `commandPalette/CommandPalette.tsx` 实现两级列表、面包屑返回、禁用原因、异步执行状态与错误页脚；顶层 `Dialog` 仅在打开时挂载对话框，状态随关闭重置。根层级经 `buildGroups` 按分组顺序分块，二级层级直接渲染文件夹返回的数组，不再分组，因此行序由目录决定。
- 行尾内容由 `commandPalette/rowTail.ts` 的 `rowTail(item)` 一处决定：禁用行给 `disabledReason`（缺失时 `当前不可用`），其余能经 `parseRoute` 解析为应用路由的提示返回 `null` 不渲染，站点 URL、Stack 名、镜像引用、成员数量照常显示。判定用路由表而不是 `/` 前缀：`normalizeHomepageHref` 允许 `/docs` 这种同源站内首页地址，按前缀丢会把真实链接吞掉。目标路由曾经占着行尾：`at()` 与 `atCurrent()` 的同址判定需要 `href`，与展示无关，去掉后服务分区的行尾就是两段 ULID 的路由，把标题压到零宽。行尾两个分支都带 `min-w-0` 与宽度上限（提示 50%、原因 55%）并自行 `truncate`——长站点 URL 与长禁用原因同样会挤掉标题。`web/tests/commandPalette.test.ts` 用真实的服务分区路由与任务路由覆盖丢弃规则，用 `/docs`、`/healthz?probe=1` 覆盖同源站内路径的保留；`components-commandpalette--interaction` 用同一条服务路由当 fixture，断言行尾不渲染、标题仍占行宽一半以上，并对长提示与长原因两支行宽占比设限——此前的 fixture 用的是自造字符串和 `>80px` 阈值，证明不了标题没被压没。
- 键位落点由 `match.ts` 的 `nextRenderedIndex(items, order, from, delta)` 与 `edgeRenderedIndex(items, order, edge)` 算出，`order` 是行在列表里的渲染顺序：根层级取自 `buildGroups` 的分组块，二级层级是自身顺序的恒等映射。按数组下标走会在分组边界跳到屏幕另一端，这是"按住方向键落在不连续位置"的直接原因。`moveBy` 用函数式 `setActiveIndex`，以本次提交前的光标为基准，按住键时两枚事件落在同一帧也不会丢一步。
- 键盘滚动由 `useLayoutEffect` 驱动的 `scrollRowsIntoView` 完成：先对渲染顺序的第 3 行（或已到末尾时的第 2 行）调 `scrollIntoView({ block: 'nearest' })`，再对选中行调一次，后一次调用兜底，所以带宽超出视口时选中行仍可见。方向由渲染位置比较得出，不能用条目下标：分组会把"下一项"排到屏幕上方。列表带 `scroll-padding-block: 8px` 作为贴边留白。
- 跟随只由键盘移动触发：`moveBy` 与 `Home`/`End` 置 `keyboardMoveRef`，effect 读取后立即清位；鼠标点选不滚动列表，否则会把行从指针下拽走。`push`/`pop` 同时把 `scrollTop` 与 `cursorRef` 归零，新层级的列表从头显示。
- 侧面板由 `CommandItem.panel`（`types.ts` 的 `CommandPanel`）驱动：`panelId` 记住面板所属的命令 id，`activePanel` 只在光标仍停在该命令上时派生（`activeItem?.id === panelId`），列表重排后面板因此关闭而不是改指另一条命令。`→`、`Enter`、`onContextMenu` 与主键单击都只开面板；面板主按钮调用该行的 `run`。`Esc` 依次关闭面板、退回一级、关闭对话框。右键只在可用行上开面板：不可用的行虽有面板也无法确认，浏览器菜单保持原生。
- 光标位置用 `activeIndex = -1` 表示"未放置"，`selectable()` 于是回退到 `edgeRenderedIndex(visible, renderOrder, 'first')`：根列表按分组绘制，命令数组的第 0 项属于另一分组，直接选中它会让面板一打开就滚到中间并在 `Enter` 时执行一条不在顶部的命令。
- 面板几何在 `App.css`：对话框以 `data-command-panel="open"` 声明面板已开，`.commandPalette[data-command-panel='open']` 加宽到 `min(96vw, 54rem)` 并留 `padding-right: 19rem`；`@media (max-width: 960px)` 撤销加宽与内边距，`.commandPalettePanel` 改 `inset: 0` 覆盖整个对话框。几何不放工具类，是因为两个状态由同一断点成对决定，而未分层规则能稳定压过对话框自身的宽度工具类。
- 面板头部的关闭按钮把焦点交还 `#command-palette-input`：覆盖模式下搜索框被遮住，不还焦点则关闭后键盘输入落在空处。对话框自身关闭时（`onCloseAutoFocus`）把焦点还给打开它的控件——挂载时捕获的 `document.activeElement`。Radix 只会还原到触发器，而这里没有 `DialogTrigger`，不接管就会落到 `body`；触发按钮在 `onClick` 里先 `focus()` 自己，因为 Safari 点击按钮不聚焦。
- `serviceActionIntent.ts` 的意图新增 `confirmed`；`useServiceDetailPageState` 的 `requestApplyUpdate` / `requestRollback` 接受 `{ skipConfirm }`，为真时跳过 `confirm()` 后继续原有执行路径。
- `commandPalette/catalog.ts` 为 update / rollback / preview / site 构造面板内容（`updatePanel` / `rollbackPanel` / `previewPanel` / `sitePanel`），数据取自 `HomepageNavItem` 的 `candidate`、`imageRef`、`homepage`。
- `serviceActionIntent.ts` 提供 `requestServiceActionIntent` / `peekServiceActionIntent` / `clearServiceActionIntent`，页面未挂载时经 `sessionStorage` 传递，已挂载时经自定义事件传递。存储的意图带 `createdAt`，超过 `SERVICE_ACTION_INTENT_TTL_MS`（60 秒）、时间戳超前当前时钟 5 秒以上（时钟回拨后旧意图不能算作新鲜）、动作未知或内容损坏即丢弃；命名了别的服务的意图保持原样，留给它自己的页面消费。事件路径同样校验动作，且页面未就绪时不消费事件。
- `pages/useServiceDetailPageState.tsx` 经 `useServiceActionIntent` 消费意图，先重算页面自身的阻塞原因（`serviceOperationBusyReason`、`busy`、`applySubmitting`、`serviceCandidateBlockedReason`、部署检查、回滚目标），有原因就写回页面错误提示，否则调用页面自己的三个 guarded handler。回滚分支按页面回滚行的顺序依次检查部署检查结论、`rollbackTargetRefreshing` 与回滚目标可用性；更新与预览分支检查候选版本与部署检查的更新结论。就绪条件是 `service !== null && !rollbackTargetRefreshing`：`refresh` 先 `setService` 再请求回滚目标，只看服务是否加载会在目标到达前消费意图，回滚因此必然被自己拒绝。判定函数放在 `pages/serviceDetailUtils.ts`，与页面行共用同一份，避免两套漂移。该 hook 留在 `serviceActionIntent.ts`，与意图协议同处一文件；回滚确认体在 `components/RollbackConfirmDetails.tsx`，两处抽出把页面 hook 压回 1200 行预算内（抽出前 1239 行）。
- `commandPalette/catalog.ts` 对没有候选版本的服务把 "更新服务" 与 "预览更新" 标为不可用并给出原因，不再让面板承诺一个页面必然拒绝的动作。
- "指向当前页面"由 `baseCommands.tsx` 的 `at(target)` 与 `catalog.ts` 的 `atCurrent(actions, path)` 统一处理：比较目标 `href` 与当前位置（`href(parseRoute(currentRoutePathname()))`，两侧都含 app base），相同则 `disabled` + `当前所在页面`，主题行用 `当前主题`。除标记之外，`openService` / `openStack` 还经 `goTo` 跳过导航本身，不再压入一条与当前地址无法区分的历史。
- `Shell.tsx` 挂载 `CommandPaletteHost`；顶栏触发按钮由 CSS 媒体查询控制显隐，避免与 Tailwind 工具类同权重覆盖。
- `pages/OverviewPage.tsx` 只保留"筛选首页服务"查询提供者与清除命令，服务条目改由共享目录提供。
- 首页旧的 `HomepageSearchForm`、抽屉搜索槽位与对应样式已删除。
- 意图协议补充：`useServiceActionIntent` 在 `serviceId` 变化或卸载时用 `setTimeout(0)` 删掉仍未被消费的意图，并在下一次 setup 里取消该定时器——StrictMode 的卸载重挂因此不会误删仍在等待页面的确认。
- 意图到达后的守卫按动作分流：更新分支检查候选版本与部署检查的更新结论，回滚分支按回滚行的顺序检查部署检查、刷新中与目标可用性，预览分支只看 `busy` 与候选版本（与页面预览行的 `previewDisabled` 一致，不看部署检查）。Dockrev 服务由「升级 Dockrev」入口承担更新与回滚，意图被直接拒绝并说明去向。

## Validation

- `bun --bun ./node_modules/.bin/tsc -b`
- `bun --bun ./node_modules/.bin/eslint src`
- `bun test`
- `bun run build-storybook`
- `bun run test-storybook`（`STORIES_REQUIRING_PLAY_SUCCESS` 里每条 story 都必须存在 play 函数并跑完；脚本监听 `storyFinished`、`playFunctionThrewException` 与 `unhandledErrorsWhilePlaying`，并核对 `storyStore.loadStory({ storyId })` 返回的 `playFunction` 为函数）

## Current Coverage

- 两级展开、返回、查询恢复、禁用原因与"选中即执行一次"由 `CommandPalette` story 的 play 覆盖。
- play 断言现在真的执行。`storyFinished` 只报 `success` 与空的 `reporters`，play 抛错走 `playFunctionThrewException`，脚本此前不监听该通道，四条面板 story 全部在第一条断言就抛出而套件仍然全绿；修复后 `Scroll` 的 play 逐行走完 9 次下移、6 次上移与两次同帧下移，每一步断言光标与前后两行都在视口内，并在下移后断言 `list.scrollTop > 0`。另有 7 条与本 PR 无关的既有 story play 抛错，已在 `test-storybook.mjs` 逐条点名，未纳入强制列表。
- 目录树的层级、固定两行、频率上移、跨服务行序一致、衰减、执行即记录、面板与 `skipConfirm`、无候选版本时禁用更新与预览、禁用原因与二级关键词检索由 `web/tests/commandPaletteCatalog.test.ts` 覆盖；其中一条按使用次数断言真实行序（复制镜像引用升到第 3 行），而不是只断言所有服务一致。
- 意图协议由 `web/tests/serviceActionIntent.test.ts` 覆盖：只被命名的服务读到、写入时带创建时间、未知动作被丢弃并清除、过期意图与超前时间戳被丢弃并清除，以及事件投递本身（`dispatchEvent` 收到的事件类型与 `detail`）——页面已挂载时事件是唯一投递路径，此前这条路径没有任何断言。`useServiceActionIntent` 的挂载行为（就绪前不消费、只触发一次）与就绪门依赖的 `rollbackTargetRefreshing` 复位仍没有单测，属于 storybook 交互测试之外的空档：前者需要渲染 hook，后者在 `refreshStackOnly` 的失败分支里。
- `CommandPalette` story：drilldown 段断言二级层级为扁平渲染且无分组容器；panel 段断言点击/右键只打开面板、`data-command-panel` 已置位、视图按 `matchMedia('(max-width: 960px)')` 分别校验挤压（面板宽度 = 预留内边距）或覆盖（内边距 0 且面板宽度等于 `dialog.clientWidth`）、`Esc` 先关面板、`Enter` 在面板内只执行一次并关闭面板。
- 挤压与覆盖各有其运行位置：story 校验它所在视口的那一支，覆盖模式另由 `test-storybook.mjs` 的交互段在 390×844 下真实打开面板校验；story 在 1280 下永远走不到覆盖分支。对话框有边框，覆盖比对用 `clientWidth`，用外框宽度会差 2px。
- 面板绑定命令 id 而不是行下标：`PanelReorder` story 在面板打开时让页面重新注册一组命令（插到面板所属行之前），断言面板关闭、`data-command-panel` 不再为 `open`、且没有执行任何命令。该断言可证伪——把 `activePanel` 改回只判断 `panelId !== null` 并取 `activeItem.panel`，`bun run test-storybook` 报 `1/441` 失败并正好在该断言处抛出。
- 匹配排序、分词命中、禁用项跳过、全禁用时首尾两端的回退，以及"注册相同集合不更新快照"由 `web/tests/commandPalette.test.ts` 覆盖：后者断言 `readRegisteredCommands()` 仍是同一个数组，去掉跳过分支即失败。
- 目录侧的当前页面规则由 `commandPaletteCatalog.test.ts` 覆盖：在 `currentPath()` 等于该服务地址时"打开服务详情"不可用并给出原因，同一个服务的分区行仍可用；把 `currentPath()` 切到该分区后它才不可用。频率侧补了三处可证伪断言——读取时的负经过时长夹取（去掉 `Math.max(0, …)` 会翻倍）、冷启动权重的"只播种一次"（先播种再断言 0.75）、以及两个与注册顺序和名称顺序都相反的排序用例（忽略分值即失败）。
- 基础命令的守卫与命令本身对齐：导航、设置分区与队列行都经 `at(target)` 生成，指向当前页面的那一行显示为不可用并给出原因，执行不再是"关掉面板但什么都没发生"；"立即应用更新"以 `updatePhase` 为 `ready` 为条件（与 `applyUpdate` 的早退判断一致），而不是跟随 `updatePromptVisible`——后者在每个非 idle 阶段都为真，下载中与失败时那一行会显示为可用却静默不生效。部署检查归入"导航"分组，与同为全局页面的兄弟行一致。
- 首页在窄屏与受限宽度下不再挂载搜索输入，改由外壳触发按钮进入面板。这些事实在它们真正运行的地方断言：`test-storybook.mjs` 的交互段把 `pages-overviewpage--default` 缩到 390×920，等抽屉底部的紧凑触发按钮可见、断言页面不再有搜索输入、并断言顶栏触发按钮不可见（`.commandPaletteTriggerTopbar` 在 961px 以下 `display: none`，320px 下多出 36px 会让 `documentOverflow=4`）。`OverviewPage` story 的窄屏分支只在它本身以窄视口打开时生效，冒烟段以 1280 打开，因此 CI 的保证来自交互段；story 里的断言要求元素存在再校验 `display`，否则 `!element || …` 在元素缺失时恒真。
- 更新 / 预览 / 回滚的守卫仍由服务详情页既有 handler 与其场景覆盖保证；面板侧只验证意图投递与跳转，没有新增执行路径。

## Current Status

- Status: 已实现（导航、偏好、目录与二级操作已接入；页面内的更新、清理、GHCR、归档等命令仍由各页自带入口承担）
- Lifecycle: active
- Successor: -
- Implementation: 持续演进；当前覆盖见下方记录。
- Last: 2026-12-16

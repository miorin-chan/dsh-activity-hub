# 项目文档

- [产品设计](../DESIGN.md)：目标体验、职责边界与成功标准。
- [开发约定](../AGENTS.md)：本仓库开发、测试与发版规则。
- [中文说明](../README.zh.md) · [English README](../README.md)
- [版本记录](../CHANGELOG.md)

## `sidebarActivityHub` v1 协议与宿主接口

中控台通过 `ctx.provide('sidebarActivityHub', api)` 暴露 v1 服务，并注册 `sidebar.footer.action`（`order: 90`）、
`conversation.session.header.utilities`（`order: -80`）与 `plugins.bundle.config`，
另注册 `shell.overlay`（`id: dsh-activity-hub-dialog`，
`order: 90`）承载[浮窗版本](#浮窗版本)与空白新会话页（Hero）的右侧收起态回退入口。

### 内置子插件与宿主路由

`cordis.patch.yml` 声明四行：根行 `@miorin/dsh-activity-hub` 与三个子插件行 `./background-jobs`（默认启用）、
`./approval`（默认 `disabled: true`）、`./question`（默认 `disabled: true`）。

- 宿主入口 `src/host/index.ts` 提供 `ctx.dshActivityHubHost` 注册表，不声明顶层 `export const inject`，
  避免根行或子行停留在 `fiberPhase: 'pending'`。
  子插件入口 `src/lib/{background-jobs,approval,question}.ts` 同样不导出顶层 `inject`，
  在 `apply(ctx)` 内通过 `ctx.inject(['dshActivityHubHost'], ...)` 注册活跃状态。
- `GET /api/dsh-activity-hub.subplugins` 返回 `{ subplugins: string[] }`。
  客户端在启动、`connection/reset` 与 `plugin-manager/changed` 时拉取该清单并热挂载或卸载内置采集器。
- `GET /api/dsh-activity-hub.jobs`（SSE）仅在 `./background-jobs` 活跃期间注册并订阅 `jobs.events`，
  关闭子插件时立即断开现有流并注销路由与监听。
- `src/client/hub.ts` 内置 `LEGACY_SUPERSEDED_BY`：当内置子插件活跃时，自动挂起旧版独立采集源 `dsh-approval-inbox`、
  `dsh-approval-inbox.approval`、`dsh-question-inbox` 与 `dsh-background-jobs-sidebar`；内置子插件停用时旧源恢复生效。

采集插件通过运行时 `ctx.inject(['sidebarActivityHub'], scope => ...)` 可选接入中控台。
校验 `version === 1` 后调用 `registerSource(source)`，无需在 `package.json` 的 `dsh.client.inject` 中声明依赖。

### 计数与条目操作

中控台管理标题和总数。来源通过 `items` 提供条目，通过 `onActivate` 和 `onContextMenu` 处理条目操作。

同一次订阅中，若规范化后的条目顺序和所有字段都相同，中控台沿用原快照和点击时校验的条目引用。
不同请求需要不同的条目 ID，即使标题相同。
条目移除后再出现、来源重新注册或重新订阅时，旧引用失效。

- 每个普通条目计一次，`urgency: 'info'` 和 `interactive: false` 都参与计数。
  带有效 `receipt` 的条目在计数后插回原位置，保持只读。
  来源状态提示单独显示。
- `current: true` 标出当前页面并设置 `aria-current="page"`，与浮层的 `active` 展开状态独立。
  只有新出现的 `attention` 条目会按偏好触发自动展开。
- `ActivitySource.onContextMenu(itemId, context)` 仅接收当前仍可交互的行，和点击一样使用 `ActivityActivateContext`。
  鼠标事件保留原坐标。Shift+F10 和菜单键对应的 `MouseEvent` 坐标均为零，来源可用 `rowElement` 定位。
  在窄轨中如需收起弹窗，由来源调用 `closePopover()`。
  未提供菜单的行保留浏览器默认行为。

### 来源交接与生命周期

需要兼容旧采集源时，先检查 v1 的可选方法 `registerConditionalSource(source, suppressedBy)`。
第二个参数是优先来源的 ID 数组。任一 ID 仍在注册表中（即使其列表为空）就暂停当前来源的订阅、显示和点击。
最后一个优先来源卸载后，按可见性重新订阅，读取最新快照。
每次注册变更在完成交接后统一发布。只声明单向依赖。
循环声明会让双方都暂停。新旧来源交接时，只有待处理数增加才触发自动展开，避免来源 ID 改变就打开手动收起的列表。
常规更新仍按请求行的键判断是否新增。来源应在 `items.subscribe` 建立监听，取消时释放计时器和请求订阅。
旧版中控台没有该方法，依赖互斥的插件应保留原生入口。

- **懒订阅**：声明 `subscribeWhen: 'surface-visible'` 的来源仅在 `surface.listVisible`（宽侧栏或窄轨弹出
  层或浮窗打开）为 `true` 时挂载订阅；声明 `'always'`（默认）的来源在侧栏收起时持续活跃以驱动窄轨徽标和窄屏快捷入口。
- **专属浮层**：采集源可通过 `onActivate` 获知被点击的 `rowElement`、原始事件、`closePopover` 与 `focusHeading`，
  并通过 `renderOverlay` 在中控台的独立 ErrorBoundary 中渲染自定义弹窗，同时利用 `keepMounted` 阻止空态提前卸载浮层。
- **偏好存储**。根行 `dsh-activity-hub` 通过 Cordis 的 `autoExpandAttention` 控制新待处理请求的自动展开。
  [共享偏好包](../../../packages/dsh-client-preferences/README.zh.md)迁移旧键
  `dsh.activity-hub.auto-expand-attention.v1`。
  `dsh.activity-hub.hide-when-empty.v1` 与 `dsh.activity-hub.default-expanded.v1` 继续保存在当前客户端。

### 伴生呈现面扩展

外部呈现插件（如「浮鲸传信」）可在校验 `version === 1` 后按特征检测使用以下可选成员，不改变既有采集源契约：

- `feed` 提供只读快照 `ActivityFeedSnapshot`，包含排序和来源交接后的 `rows`、
  待处理条目键 `attentionKeys` 及其更新标记 `attentionRevision`。
  单独改变加载状态、浮层保留状态或自动展开策略时，中控台更新侧栏与浮窗，`feed` 保持原快照。
  `rows` 包含回执，计算总数时应排除带 `receipt` 的条目。
  条目可选携带 `ActivityItem.sessionId`，便于呈现面区分当前会话与其他会话。
- `activate(sourceId, itemId, context)`：由外部呈现面（`surface: 'overlay'`）转发点击至对应来源的 `onActivate`，
  复用该来源的 `renderOverlay` 与 `keepMounted` 机制。
  `context.focusFallback` 供弹窗关闭回退焦点时优先调用；若侧栏自身重新激活任意条目，则清除外部回退焦点。
- `suppressAutoExpand()`：以引用计数方式临时抑制新待处理项到达时自动展开中控台列表，返回幂等释放函数；
  抑制期间仍照常推进已见键集合，释放后不会回补弹出旧条目。

### 浮窗版本

浮窗通过 `@miorin/dsh-global-overlay` 注册为浮层提供方 `dsh-activity-hub`，
再由 `shell.overlay`（`id: dsh-activity-hub-dialog`）中的 `OverlayOutlet` 仅在激活时挂载原生 `Modal`。
卡片尺寸与列表分栏沿用工作区切换器的会话、工作区弹窗。
共享管理器保证同一时刻只显示一个受管弹窗；切换器的会话、工作区弹窗与中控台弹窗互相替换，不再叠放。
快捷键命令 `activityHub.dialog` 默认未绑定（`defaults: {}`），可在 **设置 → 快捷键** 中绑定；
弹窗根元素与所有受管浮层统一使用 `dsh-global-overlay` 快捷键作用域，绑定后同一组按键可关闭或切换到它。
注册失败时只告警，侧栏与浮窗入口照常工作。

- **呈现面状态**：`ActivitySurfaceState` 新增 `dialogOpen`；浮窗打开期间 `listVisible` 为 `true`，
  按需加载的来源保持订阅，关闭后断开。
  既有采集源无需改动。
- **浮层归属**：中控台记录最近一次点击来自侧栏还是浮窗，只由那一面渲染 `renderOverlay`，避免同一浮层出现两份。
  浮窗关闭时把归属交回侧栏。外部呈现面的点击仍由侧栏承载。
- **点击与菜单**：浮窗条目的 `surface` 为 `'overlay'`；`closePopover()` 关闭浮窗，
  因此跳转类条目和浮层里的「打开会话」会带着用户离开列表。
  浮窗内的 `onContextMenu` 收到的 `closePopover` 为空操作，菜单原地打开。
- **自动展开**：浮窗打开期间通过 `suppressAutoExpand()` 抑制侧栏自动展开，关闭后释放。

## 验证命令

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm run check
pnpm pack --dry-run --json
```

在工作区根目录执行骨架校验：

```sh
node tools/new-dsh-plugin/cli.mts --check plugins/dsh-activity-hub
```

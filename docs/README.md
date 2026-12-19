# 项目文档

- [产品设计](../DESIGN.md)：目标体验、职责边界与成功标准。
- [开发约定](../AGENTS.local.md)：本仓库开发、测试与发版规则。
- [中文说明](../README.zh.md) · [English README](../README.md)
- [版本记录](../CHANGELOG.md)

## `sidebarActivityHub` v1 协议与宿主接口

中控台为纯 Client 侧插件（`src/host/index.ts` 为空壳），通过 `ctx.provide('sidebarActivityHub', api)` 暴露 v1 服务，
并注册 `sidebar.footer.action`（`order: 90`）、`shell.overlay`（`order: 90`）、
`conversation.session.header.utilities`（`order: 90`）与 `plugins.bundle.config`。

采集插件通过运行时 `ctx.inject(['sidebarActivityHub'], scope => ...)` 可选接入中控台。
校验 `version === 1` 后调用 `registerSource(source)`，无需在 `package.json` 的 `dsh.client.inject` 中声明依赖。

### 导航与来源操作

在移交会话导航前检查 `supportsNavigation === true`。
旧版 v1 缺少该字段时，来源仍可上报实时活动，同时保留自己的导航入口。

- `ActivityItem.navigation` 仅在 `urgency: 'info'` 且值为 `true` 时生效。
  导航行参与平铺与时间倒序，不计入实时数量，也不触发自动展开。
  其他紧迫度照常计数。`current: true` 标出当前页面并设置 `aria-current="page"`，与浮层的 `active` 展开状态独立。
- `ActivitySource.onContextMenu(itemId, context)` 仅接收当前仍可交互的行，和点击一样使用 `ActivityActivateContext`。
  鼠标事件保留原坐标。Shift+F10 和菜单键对应的 `MouseEvent` 坐标均为零，来源可用 `rowElement` 定位。
  在窄轨中如需收起弹窗，由来源调用 `closePopover()`。
  未提供菜单的行保留浏览器默认行为。
- `ActivitySource.renderHeaderAction(context)` 与 `renderOverlay` 一样作为独立 React 组件渲染，
  接收 `ActivityOverlayContext`。
  宽侧栏和窄轨弹窗按来源顺序在标题右侧显示操作。
  按钮的样式、可访问名称、提示和事件由来源提供。
  组件可以返回 `null`，也可通过 `keepMounted` 在无条目时保留新建入口。
  每个组件单独隔离渲染错误。

### 来源交接与生命周期

需要兼容旧采集源时，先检查 v1 的可选方法 `registerConditionalSource(source, suppressedBy)`。
第二个参数是优先来源的 ID 数组。任一 ID 仍在注册表中（即使其列表为空）就暂停当前来源的订阅、显示和点击。
最后一个优先来源卸载后，按可见性重新订阅，读取最新快照。
每次注册变更在完成交接后统一发布。只声明单向依赖。
循环声明会让双方都暂停。新旧来源交接时，只有待处理数增加才触发自动展开，避免来源 ID 改变就打开手动收起的列表。
常规更新仍按请求行的键判断是否新增。来源应在 `items.subscribe` 建立监听，取消时释放计时器和请求订阅。
旧版中控台没有该方法，依赖互斥的插件应保留原生入口。

- **懒订阅**：声明 `subscribeWhen: 'surface-visible'` 的来源仅在 `surface.listVisible`（宽侧栏或窄轨弹出
  层打开）为 `true` 时挂载订阅；声明 `'always'`（默认）的来源在侧栏收起时持续活跃以驱动窄轨徽标和窄屏快捷入口。
- **专属浮层**：采集源可通过 `onActivate` 获知被点击的 `rowElement`、原始事件、`closePopover` 与 `focusHeading`，
  并通过 `renderOverlay` 在中控台的独立 ErrorBoundary 中渲染自定义弹窗，同时利用 `keepMounted` 阻止空态提前卸载浮层。
- **偏好存储**：使用浏览器 `localStorage` 键 `dsh.activity-hub.hide-when-empty.v1`、
  `dsh.activity-hub.default-expanded.v1` 与 `dsh.activity-hub.auto-expand-attention.v1`，
  存储受限时自动回退默认值并在设置行内提示保存失败。

### 伴生呈现面扩展

外部呈现插件（如「浮鲸传信」）可在校验 `version === 1` 后按特征检测使用以下可选成员，不改变既有采集源契约：

- `feed`：只读快照源（`ActivityFeedSnapshot`），暴露经过排序与交接过滤后的当前条目列表（`rows`）和实时计数（`counts`）。
  条目可选携带 `ActivityItem.sessionId`，便于呈现面区分当前会话与其他会话。
- `activate(sourceId, itemId, context)`：由外部呈现面（`surface: 'overlay'`）转发点击至对应来源的 `onActivate`，
  复用该来源的 `renderOverlay` 与 `keepMounted` 机制。
  `context.focusFallback` 供弹窗关闭回退焦点时优先调用；若侧栏自身重新激活任意条目，则清除外部回退焦点。
- `suppressAutoExpand()`：以引用计数方式临时抑制新待处理项到达时自动展开中控台列表，返回幂等释放函数；
  抑制期间仍照常推进已见键集合，释放后不会回补弹出旧条目。

## 验证命令

```sh
pnpm install --frozen-lockfile
npm test
npm run check
npm pack --dry-run --json
```

在工作区根目录执行骨架校验：

```sh
node tools/new-dsh-plugin/cli.mts --check plugins/dsh-activity-hub
```

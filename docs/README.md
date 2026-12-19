# 项目文档

- [产品设计](../DESIGN.md)：目标体验、职责边界与成功标准。
- [开发约定](../AGENTS.local.md)：本仓库开发、测试与发版规则。
- [中文说明](../README.zh.md) · [English README](../README.md)
- [版本记录](../CHANGELOG.md)

## `sidebarActivityHub` v1 协议与宿主接口

中控台为纯 Client 侧插件（`src/host/index.ts` 为空壳），通过 `ctx.provide('sidebarActivityHub', api)` 暴露 v1 服务，
并注册 `sidebar.footer.action`（`order: 90`）、`shell.overlay`（`order: 90`）、
`conversation.session.header.utilities`（`order: 90`）与 `plugins.bundle.config`。

采集插件不在 `package.json` 的 `dsh.client.inject` 中硬依赖本包，
而是通过运行时 `ctx.inject(['sidebarActivityHub'], scope => ...)` 弱连接并校验 `version === 1` 后调
用 `registerSource(source)`。

- **懒订阅**：声明 `subscribeWhen: 'surface-visible'` 的来源仅在 `surface.listVisible`（宽侧栏或窄轨弹出
  层打开）为 `true` 时挂载订阅；声明 `'always'`（默认）的来源在侧栏收起时持续活跃以驱动窄轨徽标和窄屏快捷入口。
- **专属浮层**：采集源可通过 `onActivate` 获知被点击的 `rowElement`、原始事件、`closePopover` 与 `focusHeading`，
  并通过 `renderOverlay` 在中控台的独立 ErrorBoundary 中渲染自定义弹窗，同时利用 `keepMounted` 阻止空态提前卸载浮层。
- **偏好存储**：使用浏览器 `localStorage` 键 `dsh.activity-hub.hide-when-empty.v1`、
  `dsh.activity-hub.default-expanded.v1` 与 `dsh.activity-hub.auto-expand-attention.v1`，
  存储受限时自动回退默认值并在设置行内提示保存失败。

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

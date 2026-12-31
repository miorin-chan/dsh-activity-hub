# dsh-activity-hub

[English](README.md)

在左侧边栏底部、设置项上方提供统一的 **中控台** 平铺列表，汇总待审批、后台任务、
服务启动提案及其他接入 `sidebarActivityHub` 服务的跨会话动态。

## 安装

全新检出时先运行 `pnpm --dir ../../packages/dsh-client-preferences install --frozen-lockfile` 构
建[共享偏好包](../../packages/dsh-client-preferences/README.zh.md)。
在插件目录运行 `pnpm install --frozen-lockfile` 完成构建，再从 **插件 → 添加插件** 选择本目录。

## 使用

- 内置三个子插件：**侧栏后台任务**（`@miorin/dsh-activity-hub/background-jobs`，
  默认启用）、**侧栏待审批**（`@miorin/dsh-activity-hub/approval`，
  默认关闭）与 **侧栏待答复**（`@miorin/dsh-activity-hub/question`，默认关闭），
  并继续汇总其他接入 `sidebarActivityHub` 的外部插件（如 `@miorin/dsh-byo-service-hosts`、
  `@miorin/dsh-watched-sessions`）。
- 在 **插件** 或 **设置 → 模块化改良计划** 中开关子插件即可实时生效，无需重启 DSH。
  启用内置审批或待答复子插件后，会话内的原生审批或提问卡片会收起为输入框下方的提示条；
  若本机仍装着旧版独立包（`@miorin/dsh-approval-inbox`、
  `@miorin/dsh-question-inbox` 或 `@miorin/dsh-background-jobs-sidebar`），对应的旧源会自动挂起，停用内置子插件后恢复。
- 左侧圆点表示紧迫度（警告强调色代表阻塞待决策或正在停止，业务强调色代表后台运行中），第一行右侧极短标签标明条目类型。
- 点击条目会调用对应采集源注册的交互（如原地弹出审批/服务启动浮层，或直接跳转到来源会话）；共享任务等只读条目不可点击。
- 标题显示所有来源的条目总数。空闲会话和只读条目各计一次，完成回执在原位短暂停留，不计入总数。
- 当前页面高亮显示。对支持菜单的条目，右键点击或聚焦后按 Shift+F10 或菜单键即可打开菜单。
  侧栏收起后，窄轨弹窗提供相同操作。
- 在插件详情页设置 **有待处理请求时自动展开**，使用同一份 DSH 配置的客户端会共享这一选择。
  **无内容时隐藏** 和 **默认展开** 仅保存在当前浏览器或桌面端。
- 侧栏收起后，后台任务等按需加载的来源会断开连接。
  显示窄轨的布局会保留中控台按钮，即使已开启空态隐藏。
  有来源尚未连接、正在加载或加载失败，且没有可计数条目时，窄轨只显示图标。
  窄屏仅在存在待处理请求时于顶栏显示快捷入口。
- 可在 **设置 → 快捷键** 中为「中控台浮窗」绑定快捷键（默认未绑定），打开或关闭与会话、工作区弹窗同风格的中控台浮窗。
  会话、工作区与中控台弹窗共用同一个弹窗位置：按另一方快捷键会切换到它，同一时刻只显示一个弹窗。
  浮窗与侧栏列表共用同一份排序、计数与条目操作，打开期间后台任务等按需来源保持连接。
  方向键在条目间移动焦点，回车或空格触发条目，跳转到其他会话时浮窗自动关闭。

## 限制

- 侧栏中控台本身不直接采集数据，需配合至少一个采集源插件使用。
- 停用本插件会立即移除侧栏分区、快捷入口与 `sidebarActivityHub` 服务，不影响 DSH 原生功能。

## 实拍截图

<picture> <source media="(prefers-color-scheme: dark)" srcset="docs/assets/screenshots/main-dark.png"> <img
width="226" alt="侧栏中控台平铺显示待审批、待回答、服务提案与后台任务" src="docs/assets/screenshots/main-light.png"> </picture>

[项目文档](docs/README.md)

# dsh-activity-hub

[中文说明](README.zh.md)

Unifies cross-session approvals, background jobs, service launch proposals, and other registered activity sources
into one flat sidebar section (**Activity hub**) above Settings.

## Installation

In a source checkout, run `pnpm install` to build `index.js` and `client.js`,
then open **Plugins → Add plugin** and select this directory.
Prepare the shared overlay package with `pnpm --dir ../../packages/dsh-global-overlay install --frozen-lockfile`
before installing here in a fresh checkout.

## Usage

- **Activity hub** appears near the bottom of the left sidebar with built-in sub-plugins
  for background jobs (`@miorin/dsh-activity-hub/background-jobs`, enabled by default),
  tool approvals (`@miorin/dsh-activity-hub/approval`, disabled by default),
  and questions (`@miorin/dsh-activity-hub/question`, disabled by default),
  plus any external registered sources (such as `@miorin/dsh-byo-service-hosts` or `@miorin/dsh-watched-sessions`).
- Toggle any built-in sub-plugin in **Plugins** or **Settings → Atlas** without restarting DSH.
  Enabling a built-in approval or question sub-plugin collapses native conversation cards
  into compact notices below the message field,
  and automatically suspends any legacy standalone collector (`@miorin/dsh-approval-inbox`,
  `@miorin/dsh-question-inbox`, or `@miorin/dsh-background-jobs-sidebar`) if still installed.
- Status dots convey urgency (warning accent for blocking actions and stopping tasks,
  business accent for running tasks), while trailing tags identify each item's type.
- Click an item to run the source plugin's action (open an anchored review overlay or jump to the owning session).
  Non-interactive rows (such as shared background jobs) stay read-only.
- The heading shows one total across sources. Idle sessions and read-only items count once each.
  Completion receipts stay in place briefly and are excluded from the total.
- The current page is highlighted.
  To open a supported row menu, right-click the row or focus it and press Shift+F10 or the Menu key.
  The same controls are available in the collapsed sidebar's popover.
- Open the plugin detail page to configure **Hide when empty**, **Expand by default**,
  and **Auto-expand on attention items**.
- When the sidebar collapses, on-demand sources such as background jobs disconnect.
  The rail keeps a button to reconnect even with **Hide when empty** enabled.
  If a source is loading or offline and there are no items to count, the rail shows only the icon.
  On narrow screens, a header shortcut appears while attention items are waiting.
- Press **Mod+Shift+E** (`⌘⇧E` on macOS, `Ctrl+Shift+E` elsewhere) to open or close the Activity hub dialog,
  styled like the session and workspace dialogs.
  Rebind it in **Settings → Shortcuts**; Linux Web starts unbound.
  Session, workspace, and Activity hub dialogs share one slot: pressing another dialog's shortcut switches to it,
  so only one dialog is visible at a time.
  The dialog shares the sidebar list's order, total, and row actions,
  and keeps on-demand sources connected while it is open.
  Arrow keys move between rows, Enter or Space runs the focused row, and jumping to another session closes the dialog.

## Limits

- Activity hub itself collects no data; enable one or more collector plugins alongside it.
- Disabling the plugin removes the sidebar section, shortcuts, and the `sidebarActivityHub` client service immediately
  without affecting native DSH panels.

## Screenshots

<picture> <source media="(prefers-color-scheme: dark)" srcset="docs/assets/screenshots/main-en-dark.png"> <img
width="226" alt="Activity hub listing pending approvals, a question, a service proposal, and a running job"
src="docs/assets/screenshots/main-en-light.png"> </picture>

[Project docs](docs/README.md)

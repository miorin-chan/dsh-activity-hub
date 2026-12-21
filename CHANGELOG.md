# Changelog

## Unreleased

- The Activity hub dialog now registers with `@miorin/dsh-global-overlay` alongside the workspace switcher's session
  and workspace dialogs.
  One dialog is visible at a time; another dialog's shortcut replaces the current one,
  all managed overlays share the `dsh-global-overlay` shortcut scope, and closing restores the focus target captured
  before the first dialog opened.
- Added the Activity hub dialog: **Mod+Shift+E** (rebindable, unbound on Linux Web) opens the same sorted list,
  total, and row actions in a host Modal styled like the workspace switcher's session and workspace dialogs.
  The dialog keeps on-demand sources connected while open, hosts the source overlays it opens,
  closes when a row navigates away, and leaves the sidebar list collapsed while it shows new attention items.
- `sidebarActivityHub` v1 surface snapshots gained `dialogOpen`; `listVisible` is now also `true`
  while the dialog is open.

## 0.1.0

- Initial release of `@miorin/dsh-activity-hub` (侧栏中控台 / Activity hub)
  exposing the `sidebarActivityHub` v1 Cordis client service, flat urgency-sorted sidebar feed,
  auto-hide when empty, adaptive footer space, 56 px collapsed rail popover, narrow-screen attention shortcut,
  and browser-local preferences.

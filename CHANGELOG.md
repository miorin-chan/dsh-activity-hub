# Changelog

## 0.1.6 — 2026-12-30

- Support DSH 0.4.1 and align the installation range and build dependencies with this release line.

## 0.1.5 — 2026-12-29

- Leave activity hub dialog shortcut unbound by default.
- Add full-window showcase scene for organization profile.

## 0.1.4 — 2026-12-29

- Merge the standalone background jobs, approval, and question collectors into built-in sub-plugins:
  `./background-jobs` (enabled by default), `./approval` (disabled by default, item-level `workflowImpact`),
  and `./question` (disabled by default, item-level `workflowImpact`).
- Add `GET /api/dsh-activity-hub.subplugins` for live sub-plugin syncing, mount `jobs.events`
  and `GET /api/dsh-activity-hub.jobs` SSE only while `background-jobs` is active,
  and deduplicate superseded legacy collectors with `LEGACY_SUPERSEDED_BY`.
- Pin `@miorin/dsh-client-micro-ui` and `@miorin/dsh-global-overlay` to published `0.1.1` versions.

## 0.1.3 — 2026-12-28

- Use the shared activity protocol and device preference store for the sidebar feed.
- Reduce the size of the client bundle by minifying it.

## 0.1.2 — 2026-12-26

- Support the DSH 0.4.0 release line.
- Smooth task enter, exit, and reorder motion and keep activity dots circular.
- Declare Atlas surface and landmark anchor metadata.

## 0.1.1 — 2026-12-22

- Stack the collapsed-sidebar badge with other plugins' buttons so its icon and count stay fully visible.
- Noted on the detail page that these settings are saved only in the current browser or desktop app.
- Declare Atlas settings group and search keywords, shorten the plugin detail page, and refine localized copy.

## 0.1.0 — 2026-12-21

- Initial release of `@miorin/dsh-activity-hub` (侧栏中控台 / Activity hub)
  exposing the `sidebarActivityHub` v1 Cordis client service, flat urgency-sorted sidebar feed,
  auto-hide when empty, adaptive footer space, and browser-local preferences.
- Added the centered Activity hub dialog (`Mod+Shift+E`, rebindable, unbound on Linux Web) coordinated
  via `@miorin/dsh-global-overlay` so only one managed dialog is visible at a time and closing restores focus.
- Added the right-side collapsed-sidebar header badge (`conversation.session.header.utilities`
  with blank Hero header fallback) opening the centered dialog directly,
  replacing the old narrow-screen corner shortcut.
- Exposed the native plugin switch to Atlas via `atlas/settings.json`.

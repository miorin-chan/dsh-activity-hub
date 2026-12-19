# dsh-activity-hub

[中文说明](README.zh.md)

Unifies cross-session approvals, background jobs, service launch proposals, and other registered activity sources
into one flat sidebar section (**Activity hub**) above Settings.

Requires DeepSeek Harness Web `0.3.0-rc.4` or compatible `0.3.0` builds.

## Installation

In a source checkout, run `pnpm install` to build `index.js` and `client.js`,
then open **Plugins → Add plugin** and select this directory (or install through **List Modular Improvement Plan**).

## Usage

- **Activity hub** appears near the bottom of the left sidebar whenever registered sources (such
  as `@miorin/dsh-approval-inbox`, `@miorin/dsh-question-inbox`, `@miorin/dsh-background-jobs-sidebar`,
  or `@miorin/dsh-byo-service-hosts`) publish items.
- Status dots convey urgency (warning accent for blocking actions and stopping tasks,
  business accent for running tasks), while trailing tags identify each item's type.
- Click an item to run the source plugin's action (open an anchored review overlay or jump to the owning session).
  Non-interactive rows (such as shared background jobs) stay read-only.
- Open the plugin detail page (or its row in List Atlas) to configure **Hide when empty**, **Expand by default**,
  and **Auto-expand on attention items**.
- When the sidebar collapses, on-demand sources such as background jobs disconnect.
  The rail keeps a button to reconnect even with **Hide when empty** enabled.
  The count includes only live items.
  When no items are live and a source is offline, only the icon appears.
  On narrow screens, a header shortcut appears while attention items are waiting.

## Limits

- Activity hub itself collects no data; enable one or more collector plugins alongside it.
- Disabling the plugin removes the sidebar section, shortcuts, and the `sidebarActivityHub` client service immediately
  without affecting native DSH panels.

[Project docs](docs/README.md)

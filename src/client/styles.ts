/** Rules shared by every list surface: the sidebar footer, its rail popover, and the dialog. */
export const SHARED_STYLES = `
  .dah {
    --dah-gutter: var(--dsh-sidebar-row-padding, 12px);
    --dah-inset: var(--dsh-sidebar-paint-inset, 3px);
    --dah-ease: cubic-bezier(0.32, 0.72, 0, 1);
    min-inline-size: 0;
    font-size: 14px;
  }
  .dah :where(h2, ul, li) {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .dah :where(.dah-heading, button.dah-row, .dah-badge) {
    border: 0;
    background: transparent;
    font: inherit;
    cursor: pointer;
    padding: 0;
  }
  .dah [aria-disabled="true"] {
    cursor: default;
  }
  .dah :focus-visible {
    outline: var(--dsw-focus-ring-width, 1px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
    outline-offset: -2px;
  }
  .dah [data-tone="warn"] { color: var(--dsw-alias-state-warn-primary); }
  .dah [data-tone="brand"] { color: var(--dsw-alias-brand-primary); }
  .dah [data-tone="business"] { color: var(--dsw-alias-state-business-primary); }
  .dah [data-tone="success"] { color: var(--dsw-alias-state-success-primary); }
  .dah [data-tone="error"] { color: var(--dsw-alias-state-error-primary); }
  .dah-row-title, .dah-kind, .dah-source, .dah-meta {
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Unified smooth grid-track reveal/collapse for rows, status notices, and the wide section */
  .dah-fold {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 1fr;
    transition: grid-template-rows var(--dah-dur-in, 260ms) var(--dah-ease);
  }
  .dah-fold > .dah-fold-inner {
    min-block-size: 0;
    min-inline-size: 0;
    overflow: clip;
    opacity: 1;
    transform: translateY(0);
    transition: opacity 180ms ease-out 25ms, transform var(--dah-dur-in, 260ms) var(--dah-ease);
  }
  .dah-fold[data-motion="enter"] { grid-template-rows: 0fr; }
  .dah-fold[data-motion="enter"] > .dah-fold-inner {
    opacity: 0;
    transform: translateY(var(--dah-shift-in, 6px));
  }
  .dah-fold[data-motion="exit"] {
    grid-template-rows: 0fr;
    pointer-events: none;
    transition: grid-template-rows var(--dah-dur-out, 230ms) var(--dah-ease);
  }
  .dah-fold[data-motion="exit"] > .dah-fold-inner {
    opacity: 0;
    transform: translateY(var(--dah-shift-out, -4px));
    transition: opacity 130ms ease-out, transform 200ms var(--dah-ease);
  }
  .dah-fold[data-motion-instant],
  .dah-fold[data-motion-instant] > .dah-fold-inner {
    transition: none !important;
  }

  /* Flat 44px two-line item rows */
  .dah-row {
    display: flex;
    align-items: flex-start;
    gap: var(--dsh-sidebar-label-gap, 6px);
    box-sizing: border-box;
    inline-size: 100%;
    padding: 5px calc(var(--dah-gutter) - var(--dah-inset));
    border-radius: var(--dsw-radius-md, 9px);
    color: var(--dsw-alias-label-primary);
    text-align: start;
    mask-image: var(--fade, none);
  }
  .dah-row[aria-expanded="true"], .dah-row[aria-current="page"] {
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dah-row[data-receipt="success"] { --dah-result: var(--dsw-alias-state-success-primary); }
  .dah-row[data-receipt="error"] { --dah-result: var(--dsw-alias-state-error-primary); }

  .dah-dot {
    flex: 0 0 6px;
    block-size: 6px;
    border-radius: 50%;
    corner-shape: round;
    margin: 6px 5px 0;
    color: var(--dsw-alias-label-caption);
    background: currentColor;
  }

  .dah-body {
    flex: 1;
    min-inline-size: 0;
    display: flex;
    flex-direction: column;
  }
  .dah-top, .dah-sub {
    display: flex;
    align-items: center;
    gap: 6px;
    min-inline-size: 0;
  }
  .dah-row-title, .dah-source {
    flex: 1;
  }
  .dah-row-title {
    font-size: 13px;
    line-height: 18px;
  }
  .dah-kind {
    max-inline-size: 40%;
    font-size: 11px;
    line-height: 16px;
    padding: 0 5px;
    border-radius: 4px;
    color: var(--dsw-alias-label-secondary);
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dah-kind[data-tone="brand"] {
    background: color-mix(in srgb, currentColor 10%, transparent);
    font-weight: 500;
  }
  .dah-sub {
    font-size: 12px;
    line-height: 16px;
    color: var(--dsw-alias-label-tertiary);
  }
  .dah-meta {
    max-inline-size: 60%;
    font-variant-numeric: tabular-nums;
  }
  .dah-row[data-receipt] .dah-meta {
    color: color-mix(in srgb, var(--dah-result) 65%, var(--dsw-alias-label-primary));
  }

  .dah-statuses {
    display: flex;
    flex-direction: column;
    overflow-wrap: anywhere;
    color: var(--dsw-alias-label-secondary);
    font-size: 12px;
    line-height: 16px;
  }
  .dah-status-item {
    --dah-shift-in: 3px;
    --dah-shift-out: -2px;
    --dah-dur-in: 220ms;
    --dah-dur-out: 200ms;
  }
  .dah-status-text {
    display: block;
    padding: 2px var(--dah-gutter);
  }
  .dah-status-item:first-child .dah-status-text { padding-block-start: 4px; }
  .dah-status-item:last-child .dah-status-text { padding-block-end: 6px; }
  /* Let the last notice finish fading before revealing the empty label. */
  .dah:has(.dah-status-item[data-motion="exit"]) :is(.dah-empty, .dah-dialog-empty) { display: none; }

  @media (hover: hover) {
    button.dah-row:not(:disabled):hover {
      background: var(--dsw-alias-interactive-bg-hover);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .dah-row[data-receipt] {
      animation: dah-confirm 700ms ease-out;
    }
    @keyframes dah-confirm {
      from { background: color-mix(in srgb, var(--dah-result) 12%, transparent); }
    }
    @keyframes dah-fade-in {
      from { opacity: 0; }
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .dah-fold,
    .dah-fold > .dah-fold-inner {
      transition: none;
    }
  }
`

/** Sidebar footer chrome: the disclosure header, collapsible pane, rail badge with popover, and narrow shortcut. */
export const FOOTER_STYLES = `
  /* The footer is a flex row. Wrapping gives the wide section its own full-width line
     and stacks the 36px badge with other plugins' buttons in the 56px collapsed rail. */
  :has(> [data-slot="sidebar.footer.action"] > [data-slot-item] > .dah[data-wide]) {
    flex-wrap: wrap;
  }
  .dah[data-wide] {
    flex: 0 0 100%;
  }
  .dah[data-wide="true"] {
    --dah-shift-in: 8px;
    --dah-shift-out: 6px;
    --dah-dur-in: 270ms;
    --dah-dur-out: 240ms;
  }
  .dah[data-wide="false"] {
    flex: none;
  }

  /* Keep the empty hint on the disclosure line, clear of the next footer action. */
  .dah-header {
    display: flex;
    align-items: center;
    block-size: 36px;
    gap: 8px;
    padding-inline: calc(var(--dah-gutter) - 4px) var(--dah-gutter);
    color: var(--dsw-alias-label-tertiary);
  }
  .dah-header h2 {
    display: flex;
    min-inline-size: 0;
    max-inline-size: 100%;
    font: inherit;
  }
  .dah-heading {
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: 3px;
    min-inline-size: 0;
    max-inline-size: 100%;
    block-size: 24px;
    border-radius: 6px;
    color: inherit;
    text-align: start;
    transition: color 100ms ease;
  }
  .dah-label-group {
    padding-inline-start: 4px;
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    min-inline-size: 0;
    line-height: 20px;
  }
  .dah-title, .dah-empty {
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dah-empty {
    margin-inline-start: auto;
    font-size: 12px;
    line-height: 18px;
    text-align: end;
  }
  .dah-header:has(.dah-empty:not([hidden])) h2 { max-inline-size: 65%; }
  .dah-count {
    flex: none;
    font-variant-numeric: tabular-nums;
  }
  .dah-arrow {
    display: inline-grid;
    flex: none;
    place-items: center;
    inline-size: 22px;
    block-size: 24px;
    color: var(--dsw-alias-label-caption);
    transition: color 100ms ease;
  }
  .dah-arrow > svg {
    transition: transform 150ms var(--ds-ease-in-out, ease-in-out);
  }
  .dah-heading:dir(rtl) .dah-arrow > svg { transform: rotate(180deg); }
  .dah-heading[aria-expanded="true"] .dah-arrow > svg { transform: rotate(90deg); }

  /* Collapsible pane */
  .dah-pane {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 1fr;
    opacity: 1;
    transition: grid-template-rows 240ms var(--dah-ease), opacity 160ms ease-out;
  }
  .dah-pane[inert] {
    grid-template-rows: 0fr;
    opacity: 0;
    transition: grid-template-rows 220ms var(--dah-ease), opacity 120ms ease-out;
  }
  .dah-clip {
    min-block-size: 0;
    min-inline-size: 0;
    overflow: clip;
  }
  .dah-content {
    max-block-size: var(--dsh-activity-hub-list-limit, min(16rem, 32dvh));
    overflow: auto;
    overscroll-behavior: contain;
    transform: translateY(0);
    transition: transform 240ms var(--dah-ease);
  }
  .dah-pane[inert] .dah-content {
    transform: translateY(4px);
  }
  .dah-list {
    padding-inline: var(--dah-inset);
  }

  /* 56px collapsed rail badge & popover */
  .dah-badge {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 3px;
    inline-size: 36px;
    block-size: 36px;
    border-radius: 8px;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--dsw-alias-label-secondary);
  }
  .dah-popover[popover] {
    inset: auto auto 54px 56px;
    box-sizing: border-box;
    inline-size: min(292px, 82vw);
    background: var(--dsw-specific-input-major);
    color: var(--dsw-alias-label-primary);
    border: 0;
    box-shadow: 0 0 0 1px var(--dsw-alias-border-l1), var(--dsw-shadow-lv2);
    border-radius: 14px;
    padding: 4px 6px 6px;
  }
  .dah-popover[popover] .dah-content {
    max-block-size: min(280px, 50dvh);
  }

  @media (hover: hover) {
    .dah-heading:not([aria-disabled="true"]):hover,
    .dah-heading:not([aria-disabled="true"]):hover .dah-arrow {
      color: var(--dsw-alias-label-secondary);
    }
    .dah-badge:hover {
      background: var(--dsw-alias-interactive-bg-hover);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .dah-empty { animation: dah-fade-in 160ms ease-out; }
  }
  @media (prefers-reduced-motion: reduce) {
    .dah-pane,
    .dah-content,
    .dah-heading,
    .dah-arrow,
    .dah-arrow > svg {
      transition: none;
    }
  }
`

/** Collapsed-sidebar right-header pill: shared between `header.utilities` and blank Hero fallback. */
export const HEADER_PILL_STYLES = `
  .dah-header-pill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 28px;
    padding: 0 8px;
    border: 0.5px solid transparent;
    border-radius: var(--dsw-radius-sm, 6px);
    background: transparent;
    color: var(--dsw-alias-label-secondary);
    font: inherit;
    font-size: 12px;
    font-weight: 500;
    line-height: 1;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    -webkit-app-region: no-drag;
    opacity: 1;
    transform: translateY(0) scale(1);
    transition:
      background-color 120ms ease,
      color 120ms ease,
      opacity 170ms ease-out,
      transform 200ms cubic-bezier(0.32, 0.72, 0, 1);
  }
  .dah-header-pill[data-motion="enter"] { opacity: 0; transform: translateY(3px) scale(0.92); }
  .dah-header-pill[data-motion="exit"] {
    opacity: 0;
    transform: scale(0.92);
    pointer-events: none;
    transition: opacity 130ms ease-out, transform 140ms cubic-bezier(0.32, 0.72, 0, 1);
  }
  .dah-header-pill[data-motion-instant] { transition: none !important; }
  .dah-header-pill[data-tone="warn"] { color: var(--dsw-alias-state-warn-primary); }
  .dah-header-pill[data-tone="brand"] { color: var(--dsw-alias-brand-primary); }
  .dah-header-pill[data-tone="business"] { color: var(--dsw-alias-state-business-primary); }
  .dah-header-pill[data-tone="success"] { color: var(--dsw-alias-state-success-primary); }
  .dah-header-pill[data-tone="error"] { color: var(--dsw-alias-state-error-primary); }
  .dah-header-pill[data-open="true"] {
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dah-header-pill:focus-visible {
    outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
    outline-offset: 2px;
  }
  .dah-header-count { line-height: 1; }
  @media (hover: hover) {
    .dah-header-pill:hover {
      background: var(--dsw-alias-interactive-bg-hover);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .dah-header-pill { transition: none; }
  }
`

/**
 * The dialog card. It keeps the host Modal's mask, header, and close control, and takes the
 * card size and list framing of the workspace switcher's session and workspace dialogs:
 * 680×520 with a hairline above the list and the count in the footer.
 */
export const DIALOG_STYLES = `
  .dah.dah-dialog {
    flex: none;
    gap: 0;
    width: min(680px, 100%);
    block-size: min(520px, 100%);
    padding: 0;
    --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2);
    --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2);
  }
  .dah-dialog-content {
    flex: 1;
    min-block-size: 0;
  }
  .dah-dialog .dah-dialog-body {
    flex: 1;
    min-block-size: 0;
    margin-block-start: 0;
    padding: 8px 16px 16px;
    border-block-start: .5px solid var(--dsw-alias-border-l3);
    overflow: auto;
    overscroll-behavior: contain;
  }
  .dah-dialog .dah-list { padding-inline: 0; }
  .dah-dialog .dah-item { --dah-shift-in: -6px; }
  .dah-dialog-empty {
    margin: 0;
    padding: 12px 8px;
    font-size: 13px;
    line-height: 20px;
    color: var(--dsw-alias-label-tertiary);
  }
  /* The host Modal renders its footer as the card's last child, after the content column. */
  .dah-dialog > :last-child:not(.dah-dialog-content) {
    padding: 12px 24px 16px;
    border-block-start: .5px solid var(--dsw-alias-border-l3);
  }
  .dah-dialog-count {
    font-size: 12px;
    line-height: 18px;
    font-variant-numeric: tabular-nums;
    color: var(--dsw-alias-label-tertiary);
  }
  @media (prefers-reduced-motion: no-preference) {
    .dah-dialog-empty { animation: dah-fade-in 180ms ease-out; }
  }
  @media (max-width: 640px) {
    .dah.dah-dialog {
      width: 100%;
      block-size: 100%;
    }
  }
`

export const STYLES = SHARED_STYLES + FOOTER_STYLES

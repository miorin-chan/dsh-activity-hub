export const STYLES = `
  /* The footer is a flex row; give the wide hub section its own full-width line. */
  :has(> [data-slot="sidebar.footer.action"] > [data-slot-item] > .dah[data-wide="true"]) {
    flex-wrap: wrap;
  }
  .dah {
    flex: 0 0 100%;
    min-inline-size: 0;
    font-size: 14px;
  }
  .dah[data-wide="false"] {
    flex: none;
  }
  .dah :is(h2, ul, li, p) {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .dah :where(.dah-heading, .dah-row, .dah-badge) {
    border: 0;
    background: transparent;
    font: inherit;
    cursor: pointer;
    padding: 0;
  }
  .dah :where(.dah-heading, .dah-row, .dah-badge):disabled {
    cursor: default;
  }
  .dah :focus-visible {
    outline: var(--dsw-focus-ring-width, 1px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
    outline-offset: -2px;
  }

  /* Disclosure header matching native sidebar section headers and dsh-background-jobs-sidebar. */
  .dah-header {
    display: flex;
    align-items: center;
    block-size: 36px;
    min-inline-size: 0;
  }
  .dah-header h2 {
    display: flex;
    min-inline-size: 0;
    max-inline-size: calc(100% - var(--dsh-sidebar-row-padding, 12px) + 5px);
    margin-inline-start: calc(var(--dsh-sidebar-row-padding, 12px) - 5px);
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
    padding-inline-start: 4px;
    border-radius: 6px;
    color: var(--dsw-alias-label-tertiary);
    text-align: start;
    transition: color 100ms ease;
  }
  .dah-label-group {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    min-inline-size: 0;
    line-height: 20px;
  }
  .dah-title {
    flex: 0 1 auto;
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dah-count {
    flex: none;
    font-variant-numeric: tabular-nums;
  }
  .dah-count[data-tone="warn"] { color: var(--dsw-alias-state-warn-primary); }
  .dah-count[data-tone="business"] { color: var(--dsw-alias-state-business-primary); }
  .dah-count[data-tone="success"] { color: var(--dsw-alias-state-success-primary); }
  .dah-count[data-tone="error"] { color: var(--dsw-alias-state-error-primary); }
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
    grid-template-rows: 1fr;
    transition: grid-template-rows 180ms ease-out, opacity 110ms ease-out;
  }
  .dah-pane[inert] {
    grid-template-rows: 0fr;
    opacity: 0;
  }
  .dah-clip {
    min-block-size: 0;
    min-inline-size: 0;
    overflow: clip;
  }
  .dah-list {
    padding: 0 2px;
    max-block-size: var(--dsh-activity-hub-list-limit, min(16rem, 32dvh));
    overflow: auto;
    overscroll-behavior: contain;
  }
  .dah[data-list-clipped] .dah-list {
    visibility: hidden;
  }

  /* Flat 44px two-line item rows */
  .dah-row {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    box-sizing: border-box;
    inline-size: 100%;
    padding: 5px 6px;
    border-radius: var(--dsw-radius-sm, 6px);
    color: var(--dsw-alias-label-primary);
    text-align: start;
    mask-image: var(--fade, none);
  }
  button.dah-row {
    cursor: pointer;
  }
  .dah-row[aria-expanded="true"] {
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dah-row[data-receipt="success"] { --dah-result: var(--dsw-alias-state-success-primary); }
  .dah-row[data-receipt="error"] { --dah-result: var(--dsw-alias-state-error-primary); }

  .dah-dot {
    flex: 0 0 6px;
    block-size: 6px;
    border-radius: 50%;
    margin: 6px 3px 0;
    background: var(--dsw-alias-label-caption);
  }
  .dah-dot[data-tone="warn"] { background: var(--dsw-alias-state-warn-primary); }
  .dah-dot[data-tone="business"] { background: var(--dsw-alias-state-business-primary); }
  .dah-dot[data-tone="success"] { background: var(--dsw-alias-state-success-primary); }
  .dah-dot[data-tone="error"] { background: var(--dsw-alias-state-error-primary); }

  .dah-body {
    flex: 1;
    min-inline-size: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .dah-top {
    display: flex;
    align-items: center;
    gap: 6px;
    min-inline-size: 0;
  }
  .dah-row-title {
    flex: 1;
    min-inline-size: 0;
    font-size: 13px;
    line-height: 18px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dah-kind {
    flex: none;
    font-size: 10.5px;
    line-height: 16px;
    block-size: 16px;
    padding: 0 5px;
    border-radius: 4px;
    color: var(--dsw-alias-label-secondary);
    background: var(--dsw-alias-interactive-bg-hover);
    border: 0.5px solid var(--dsw-alias-border-l2, var(--dsw-alias-border-l1));
  }
  .dah-sub {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 6px;
    font-size: 11px;
    line-height: 16px;
    color: var(--dsw-alias-label-tertiary);
    min-inline-size: 0;
  }
  .dah-source {
    flex: 1;
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dah-meta {
    flex: none;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .dah-row[data-receipt] .dah-meta {
    color: color-mix(in srgb, var(--dah-result) 65%, var(--dsw-alias-label-primary));
  }

  .dah-empty {
    padding: 2px 12px 6px;
    color: var(--dsw-alias-label-tertiary);
    font-size: 12px;
    line-height: 18px;
  }
  .dah-statuses {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 4px 12px 6px;
    color: var(--dsw-alias-label-secondary);
    font-size: 11.5px;
    line-height: 16px;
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
  .dah-badge[data-tone="warn"] { color: var(--dsw-alias-state-warn-primary); }
  .dah-badge[data-tone="business"] { color: var(--dsw-alias-state-business-primary); }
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
  .dah-popover[popover] .dah-list {
    max-block-size: min(280px, 50dvh);
  }

  /* Narrow-screen attention shortcut */
  .dah-shortcut {
    display: none;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 0 6px;
    min-block-size: 32px;
    pointer-events: auto;
    cursor: pointer;
    color: var(--dsw-alias-state-warn-primary);
    background: transparent;
    border: 0;
    border-radius: 8px;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    -webkit-app-region: no-drag;
  }
  .dah-shortcut span { display: none; }
  @media (min-width: 360px) {
    .dah-shortcut[data-overlay="true"] span {
      display: block;
      max-inline-size: 8em;
      white-space: nowrap;
      text-overflow: ellipsis;
      overflow: hidden;
    }
  }
  .dah-shortcut[data-overlay="true"] {
    position: absolute;
    inset-inline-end: 52px;
    inset-block-start: 9px;
  }
  body:has([data-slot="shell.leading"]):not(:has([inert] [data-slot="shell.leading"])) .dah-shortcut {
    display: inline-flex;
  }
  body:has(.dah-shortcut[data-overlay="false"]) .dah-shortcut[data-overlay="true"] {
    display: none;
  }

  @media (hover: hover) {
    .dah-heading:not([aria-disabled="true"]):hover,
    .dah-heading:not([aria-disabled="true"]):hover .dah-arrow {
      color: var(--dsw-alias-label-secondary);
    }
    button.dah-row:not(:disabled):hover,
    .dah-badge:hover,
    .dah-shortcut:hover {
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
  }
  @media (prefers-reduced-motion: reduce) {
    .dah-pane,
    .dah-heading,
    .dah-arrow,
    .dah-arrow > svg {
      transition: none;
    }
  }
`

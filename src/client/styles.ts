export const STYLES = `
  /* The footer is a flex row; give the wide hub section its own full-width line. */
  :has(> [data-slot="sidebar.footer.action"] > [data-slot-item] > .dah[data-wide="true"]) {
    flex-wrap: wrap;
  }
  .dah {
    --dah-gutter: var(--dsh-sidebar-row-padding, 12px);
    --dah-inset: var(--dsh-sidebar-paint-inset, 3px);
    flex: 0 0 100%;
    min-inline-size: 0;
    font-size: 14px;
  }
  .dah[data-wide="false"] {
    flex: none;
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
  .dah-header-actions {
    display: flex;
    align-items: center;
    gap: 4px;
    flex: none;
    margin-inline-start: auto;
    max-inline-size: 50%;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .dah-header-actions:empty { display: none; }
  .dah-header-actions > * { flex: none; }
  .dah-empty:not([hidden]) + .dah-header-actions { margin-inline-start: 0; }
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
  .dah-title, .dah-empty, .dah-row-title, .dah-kind, .dah-source, .dah-meta {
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
  .dah [data-tone="warn"] { color: var(--dsw-alias-state-warn-primary); }
  .dah [data-tone="brand"] { color: var(--dsw-alias-brand-primary); }
  .dah [data-tone="business"] { color: var(--dsw-alias-state-business-primary); }
  .dah [data-tone="success"] { color: var(--dsw-alias-state-success-primary); }
  .dah [data-tone="error"] { color: var(--dsw-alias-state-error-primary); }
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
  .dah-content {
    max-block-size: var(--dsh-activity-hub-list-limit, min(16rem, 32dvh));
    overflow: auto;
    overscroll-behavior: contain;
  }
  .dah-list {
    padding-inline: var(--dah-inset);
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
    gap: 2px;
    padding: 4px var(--dah-gutter) 6px;
    overflow-wrap: anywhere;
    color: var(--dsw-alias-label-secondary);
    font-size: 12px;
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

import { css, unsafeCSS, type CSSResult } from 'lit';

// All visual values come from theme variables with a fallback chain
// --arc-* → Home Assistant variable → default (concept §5, docs/concept/room-card-theme.md).
// No backdrop-filter here: glass is the theme's job (surface: theme).
/** the colour names of rules and state looks (ok, warn, sun …) – shared by the card and its detail window */
export const colorVars = css`
  --arc-color-neutral: var(--arc-neutral-color, var(--secondary-text-color));
  --arc-color-active: var(--arc-active-color, var(--state-on-color, var(--success-color, #4caf50)));
  --arc-color-ok: var(--arc-ok-color, var(--success-color, #4caf50));
  --arc-color-info: var(--arc-info-color, var(--info-color, var(--primary-color)));
  --arc-color-warn: var(--arc-warn-color, var(--warning-color, #ffa600));
  --arc-color-crit: var(--arc-crit-color, var(--error-color, #db4437));
  --arc-color-cold: var(--arc-cold-color, rgb(122, 162, 206));
  --arc-color-warm: var(--arc-warm-color, rgb(214, 140, 96));
  --arc-color-sun: var(--arc-sun-color, rgb(242, 194, 48));
  /* open valves / working actuators: calm green (copper read like red, 14.12.2026) */
  --arc-color-actuator: var(--arc-actuator-color, var(--arc-color-ok));
`;

/** rows and lanes of the incident card – the same on the card and in its detail window (#234) */
export const incidentStyles = css`
  .inc {
    display: grid;
    grid-template-columns: 24px minmax(0, 1fr) auto;
    gap: 1px 12px;
    width: 100%;
    padding: 10px 0;
    border: none;
    border-top: 1px solid var(--divider-color, rgba(255, 255, 255, 0.12));
    background: none;
    font: inherit;
    text-align: left;
    color: var(--primary-text-color);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .inc > ha-icon { grid-row: 1 / 3; align-self: center; --mdc-icon-size: 22px; }
  .inc.crit > ha-icon, .crit-c { color: var(--arc-color-crit); }
  .inc.warn > ha-icon, .warn-c { color: var(--arc-color-warn); }
  .inc:focus-visible, .wd:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; border-radius: 6px; }
  .i-t { font-size: 15px; line-height: 1.35; overflow-wrap: anywhere; }
  .i-p, .i-w { font-size: 13px; line-height: 1.4; color: var(--secondary-text-color); }
  .i-w { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .inc .lane { grid-column: 2 / 4; margin-top: 6px; }
  /* what is one line only (now, a device in a list) */
  .inc.flat { align-items: center; }
  /* the day from 0 to 24: red strokes in full height, yellow ones half as high – told apart without colour */
  .lane { position: relative; display: block; height: 8px; border-radius: 4px; overflow: hidden; background: color-mix(in srgb, var(--primary-text-color) 11%, transparent); }
  .lane i { position: absolute; top: 25%; bottom: 25%; min-width: 4px; border-radius: 2px; background: var(--arc-color-warn); }
  .lane i.crit { top: 0; bottom: 0; border-radius: 3px; background: var(--arc-color-crit); }
  /* not yet: darker, that is not "quiet" */
  .lane u { position: absolute; top: 0; bottom: 0; right: 0; background: color-mix(in srgb, var(--arc-solid-background, var(--ha-dialog-surface-background, var(--card-background-color, #1c1c1c))) 72%, transparent); }
  /* no data */
  .lane b { position: absolute; top: 0; bottom: 0; background: repeating-linear-gradient(135deg, transparent 0 3px, var(--secondary-text-color) 3px 4px); opacity: 0.55; }
  .axis-h { position: relative; height: 16px; margin: 6px 0 2px 36px; font-size: 11px; color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
  .axis-h span { position: absolute; transform: translateX(-50%); }
  .axis-h span:first-child { transform: none; }
  .axis-h span:last-child { transform: translateX(-100%); }
  .i-sec { margin: 14px 0 6px; font-size: 13px; color: var(--secondary-text-color); }
  .i-sec:first-child { margin-top: 0; }
  /* so for days: one line per message, the rooms behind it */
  .i-last { padding: 10px 0 4px; border-top: 1px solid var(--divider-color, rgba(255, 255, 255, 0.12)); font-size: 13px; line-height: 1.6; color: var(--secondary-text-color); }
  .i-last div { display: flex; gap: 8px; align-items: baseline; }
  .i-p, .i-last div > span:last-child, .fr > span { min-width: 0; overflow-wrap: anywhere; }
  .i-last button { padding: 4px 0; border: none; background: none; font: inherit; color: var(--primary-text-color); cursor: pointer; text-decoration: underline; text-decoration-color: color-mix(in srgb, var(--secondary-text-color) 45%, transparent); text-underline-offset: 3px; }
  .dot { display: inline-block; flex: none; width: 9px; height: 9px; border-radius: 50%; background: currentColor; }
`;

const baseStyles = css`
  :host {
    ${colorVars}
    --arc-chip-background: var(--arc-chip-bg, rgba(255, 255, 255, 0.1));
    --arc-chip-radius: var(--arc-chip-border-radius, var(--ha-border-radius-md, 12px));
    --arc-segment-off: var(--arc-segment-off-color, rgba(255, 255, 255, 0.18));
    --arc-gap: var(--arc-spacing, 8px);
    /* overall size of the card's content (config scale) – the card still fills its grid cell */
    --s: var(--arc-scale, 1);
    display: block;
  }

  ha-card {
    position: relative;
    overflow: hidden;
    height: 100%;
    padding: calc(16px * var(--s)) calc(18px * var(--s));
    box-sizing: border-box;
    container-type: inline-size;
  }

  /* reduced transparency (system setting): opaque, no theme glass */
  ha-card.surface-solid {
    --ha-card-backdrop-filter: none;
    background: var(--arc-solid-background, var(--card-background-color, rgb(20, 28, 38)));
  }

  .watermark {
    position: absolute;
    right: -8px;
    bottom: -12px;
    --mdc-icon-size: 110px;
    color: var(--primary-text-color);
    opacity: 0.05;
    pointer-events: none;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    padding-right: 26px; /* room for the dog-ear */
  }

  .head-sub {
    font-size: 13px;
    color: var(--secondary-text-color);
    white-space: nowrap;
  }

  /* ---------- dog-ear: flip trigger (concept §8) – 34 px fold, 44 px hit area, no number ---------- */

  .ear {
    position: absolute;
    top: 0;
    right: 0;
    z-index: 2;
    width: 44px;
    height: 44px;
    padding: 0;
    border: none;
    background: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    /* neutral fold follows the text colour: light on dark themes, dark on light themes */
    --ear-color: var(--lvl, var(--arc-ear-color, color-mix(in srgb, var(--primary-text-color, #fff) 13%, transparent)));
  }
  .ear::before {
    content: '';
    position: absolute;
    top: 0;
    right: 0;
    width: 24px;
    height: 24px;
    border-top-right-radius: var(--ha-card-border-radius, 12px);
    /* folded corner: tinted fold + a slight shadow edge */
    background: linear-gradient(225deg, transparent 49%, var(--ear-color) 50%, color-mix(in srgb, var(--ear-color) 55%, transparent) 100%);
    filter: drop-shadow(-0.5px 0.5px 0.5px rgba(0, 0, 0, 0.2));
    transition: transform 150ms ease, opacity 150ms ease;
    transform-origin: top right;
  }
  .ear:hover::before, .ear:focus-visible::before { transform: scale(1.12); }
  .ear:focus-visible { outline: none; }
  /* a device level (ear, flip, back-side row): one colour variable the parts read */
  .lvl-warn { --lvl: var(--arc-color-warn); }
  .lvl-crit { --lvl: var(--arc-color-crit); }

  /* ---------- device back side ---------- */

  ha-card.back {
    display: flex;
    flex-direction: column;
  }
  .devlist {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    margin-top: 10px;
    overscroll-behavior: contain;
  }
  .drow { border-top: 0.5px solid var(--divider-color, rgba(255, 255, 255, 0.12)); }
  .drow:first-child { border-top: none; }
  .drow-main {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 40px;
    padding: 4px 0;
    border: none;
    background: none;
    font: inherit;
    color: var(--primary-text-color);
    text-align: left;
    cursor: pointer;
  }
  .ddot { width: 8px; height: 8px; border-radius: 50%; flex: none; background: var(--lvl, var(--arc-color-ok)); }
  .drow-main.fine { border-top: 0.5px solid var(--divider-color, rgba(255, 255, 255, 0.12)); color: var(--secondary-text-color); }
  .drow-main.fine:first-child { border-top: none; }
  .drow-main.fine .chev { margin-left: auto; --mdc-icon-size: 18px; color: var(--secondary-text-color); }
  .dname { flex: 1; min-width: 0; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .dinfo { font-size: 12px; color: var(--lvl, var(--secondary-text-color)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 55%; }
  .dexp { padding: 0 0 10px 18px; font-size: 12px; color: var(--secondary-text-color); }
  .dline { margin-bottom: 4px; }
  .dreason { margin-bottom: 6px; white-space: normal; line-height: 1.4; }
  .lvl-warn .dreason, .lvl-crit .dreason { color: var(--lvl); }
  .eid { display: flex; align-items: center; gap: 6px; margin-top: 4px; min-width: 0; }
  .eid code { font-family: var(--ha-font-family-code, monospace); font-size: 12px; color: var(--arc-color-cold); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .copy, .dlink {
    font: inherit; color: inherit; border: none; cursor: pointer;
    background: var(--arc-chip-background);
  }
  .copy { width: 28px; height: 28px; border-radius: 8px; flex: none; }
  .eid.ip .ip-l { font-size: 11px; color: var(--secondary-text-color); flex: none; }
  .eid.ip code { color: var(--primary-text-color); }
  .dlink { margin-top: 8px; padding: 6px 10px; border-radius: 10px; }
  .dacts { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .dnote { display: flex; gap: 6px; align-items: flex-start; margin: 2px 0 8px; padding: 8px 10px; border-radius: 10px;
    background: var(--arc-chip-background); color: var(--secondary-text-color); line-height: 1.35; --mdc-icon-size: 16px; }
  .dlink.pz { display: inline-flex; align-items: center; gap: 4px; --mdc-icon-size: 15px; }
  .dlink.pz.on { color: var(--arc-color-ok); }
  .lvl-ok.paused .ddot, .drow.paused .ddot, .drow.quiet .ddot { background: var(--secondary-text-color); }
  .copied { font-size: 11px; color: var(--arc-color-ok); }
  .dexport { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 6px 0 4px; }
  .dexport .copied { line-height: 1.3; }

  .head ha-icon {
    --mdc-icon-size: calc(22px * var(--s));
    color: var(--arc-color-neutral);
    flex: none;
  }

  .name {
    font-size: calc(var(--ha-font-size-l, 15px) * var(--s));
    font-weight: var(--ha-font-weight-heading, 500);
    color: var(--primary-text-color);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* ---------- header values (concept §6.5) ---------- */

  .vals {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px calc(22px * var(--s));
    margin-top: calc(4px * var(--s));
    font-variant-numeric: tabular-nums;
  }

  .hv {
    cursor: pointer;
    white-space: nowrap;
  }

  /* small icon before a header value – sits on the number's baseline, quiet */
  .hi {
    --mdc-icon-size: calc(20px * var(--s));
    color: var(--secondary-text-color);
    opacity: 0.75;
    margin-right: 3px;
    position: relative;
    top: -1px;
  }
  .hi.hi2 {
    --mdc-icon-size: calc(16px * var(--s));
  }
  .hi.tone-ok {
    color: var(--arc-color-ok);
    opacity: 0.9;
  }
  .hi.tone-warn {
    color: var(--arc-color-warn);
    opacity: 0.9;
  }
  .hi.tone-crit {
    color: var(--arc-color-crit);
    opacity: 0.95;
  }

  /* long-press must not select text or open the Android callout */
  .hv,
  .chip {
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    touch-action: manipulation;
  }

  .big {
    font-size: calc(var(--arc-value-size, 34px) * var(--s));
    font-weight: 500;
    line-height: 1.15;
    color: var(--primary-text-color);
  }

  .big2 {
    font-size: calc(var(--arc-value2-size, 24px) * var(--s));
    font-weight: 500;
    color: var(--primary-text-color);
    opacity: 0.88;
  }

  /* a long unit next to a big value: smaller and quieter, so the number carries */
  .big .unit, .big2 .unit {
    margin-left: 0.18em;
    font-size: 0.5em;
    font-weight: 400;
    color: var(--secondary-text-color);
  }

  .sub {
    margin-left: 2px;
    font-size: calc(var(--ha-font-size-s, 12px) * var(--s));
    color: var(--secondary-text-color);
    opacity: 0.7;
  }

  .dev-cold { color: var(--arc-color-cold); }
  .dev-warm { color: var(--arc-color-warm); }
  .dev-warn { color: var(--arc-color-warn); }
  .dev-crit { color: var(--arc-color-crit); }
  .dev-unknown { color: var(--disabled-text-color); }

  /* ---------- elements ---------- */

  .elements {
    display: flex;
    flex-wrap: wrap;
    gap: var(--arc-gap);
    margin-top: calc(14px * var(--s));
  }

  .elements:empty {
    display: none;
  }

  .chip {
    --chip-color: var(--arc-color-neutral);
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: calc(40px * var(--s));
    padding: 0 calc(12px * var(--s));
    border: none;
    border-radius: var(--arc-chip-radius);
    background: var(--arc-chip-background);
    color: var(--primary-text-color);
    font: inherit;
    font-size: calc(var(--ha-font-size-s, 13px) * var(--s));
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    transition: transform 150ms ease, opacity 150ms ease;
  }

  .chip:active {
    transform: scale(0.96);
  }

  .chip ha-state-icon,
  .chip ha-icon {
    --mdc-icon-size: calc(20px * var(--s));
    color: var(--chip-color);
  }

  .chip.active { --chip-color: var(--arc-color-active); }
  .chip.heating { --chip-color: var(--arc-color-actuator); }

  /* problem: not just faded – colour + text (colour is never the only carrier) */
  .chip.unavailable {
    --chip-color: var(--arc-color-crit);
    background: color-mix(in srgb, var(--arc-color-crit) 14%, var(--arc-chip-background));
    color: var(--arc-color-crit);
  }

  /* device event badge (update, battery, problem sensor) – top right of the chip / circle */
  .chip {
    position: relative;
  }
  .badge {
    position: absolute;
    top: calc(-5px * var(--s));
    right: calc(-5px * var(--s));
    width: calc(18px * var(--s));
    height: calc(18px * var(--s));
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--ha-card-background, var(--card-background-color, #1c1c1c));
    box-shadow: 0 0 0 1.5px var(--ha-card-background, var(--card-background-color, #1c1c1c));
    --mdc-icon-size: calc(13px * var(--s));
    pointer-events: none;
  }
  .chip .badge ha-icon { color: inherit; --mdc-icon-size: calc(13px * var(--s)); }
  .badge.dot { width: calc(10px * var(--s)); height: calc(10px * var(--s)); top: calc(-2px * var(--s)); right: calc(-2px * var(--s)); background: currentColor; }
  .badge.crit { color: var(--arc-color-crit); }
  .badge.warn { color: var(--arc-color-warn); }
  .badge.info { color: var(--arc-color-info); }
  .badge.muted { color: var(--secondary-text-color); }
  .stage .chip .badge { top: 0; right: auto; left: calc(50% + 12px * var(--s)); }
  .stage .chip .badge.dot { top: calc(3px * var(--s)); left: calc(50% + 15px * var(--s)); }

  /* expected offline (season, holiday): visible, quiet, not a problem */
  .chip.paused {
    opacity: 0.55;
    --chip-color: var(--secondary-text-color);
  }
  .chip.paused > ha-icon,
  .chip.paused > ha-state-icon {
    color: var(--secondary-text-color);
    opacity: 0.7;
  }
  /* radial: no coloured glow for a paused circle */
  .stage .chip.paused > ha-icon,
  .stage .chip.paused > ha-state-icon {
    background: radial-gradient(circle, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.03) 58%, transparent 74%);
  }

  .sep {
    opacity: 0.4;
  }

  /* chip body: the label under the circle */
  .cb {
    display: contents;
  }
  .txt-r,
  .t-short {
    display: none;
  }
  .stage .chip .txt-l.t-long {
    display: none;
  }
  .stage .chip .t-short {
    display: inline;
  }
  .sig {
    display: inline-flex;
  }

  /* ---------- radial layout (concept §6.2, design "Radial v2") ---------- */

  .radial {
    display: grid;
    grid-template-areas: 'stage' 'vals';
    /* minmax(0, …): the stage's height must never widen the card */
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
    gap: 4px;
  }
  .r-vals {
    grid-area: vals;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }
  .r-vals .vals {
    justify-content: center;
  }
  .r-insight {
    margin-top: calc(6px * var(--s));
    font-size: calc(var(--ha-font-size-s, 12px) * var(--s));
    color: var(--secondary-text-color);
    opacity: 0.85;
  }
  .r-insight.risk-raised { color: var(--arc-color-warn); }
  /* #235: a statement keeps its own colour – yellow next to red, grey advice, an update blue like its badge
     (mixed with the text colour: readable on light and dark themes) */
  .st.warn { color: var(--arc-color-warn); }
  .st.tip { color: var(--secondary-text-color); }
  .upd { color: color-mix(in srgb, var(--arc-color-info) 72%, var(--primary-text-color)); }
  .s-more { display: none; }
  .s-more::before { content: attr(data-n); }
  /* #193: a tap opens the messages; statements with a dot between, the rest as "+n" */
  .r-insight[role='button'] { cursor: pointer; }
  .r-insight:not(.d-info):not(.with-pollen) .sep { padding: 0 0.35em; }
  .r-insight .more { margin-left: 0.4em; padding: 0 0.45em; border-radius: 999px; background: color-mix(in srgb, currentColor 14%, transparent); white-space: nowrap; }
  .d-info .d-part { white-space: nowrap; }
  .d-info ha-icon { --mdc-icon-size: calc(14px * var(--s)); margin-right: 3px; position: relative; top: -1px; opacity: 0.8; }
  .r-insight.risk-high { color: var(--arc-color-crit); }
  /* summer pollen (#137): only kinds from amber on, coloured by level – facts, not a room status */
  .r-insight.with-pollen { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; column-gap: 0.4em; }
  .r-insight .pollen-row { display: inline-flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: calc(8px * var(--s)); }
  .r-insight .pollen { display: inline-flex; align-items: center; gap: 2px; white-space: nowrap; line-height: 1; }
  /* ha-icon sits on the text baseline by default – centre it on the text instead */
  .r-insight .pollen ha-icon { --mdc-icon-size: 1.15em; display: inline-flex; }
  .r-insight .pollen.tone-warn { color: var(--arc-color-warn); }
  .r-insight .pollen.tone-crit { color: var(--arc-color-crit); }

  /* the stage keeps its ratio (320 × 214), orbs are placed in % of it */
  .stage {
    grid-area: stage;
    position: relative;
    width: min(100%, calc(var(--stage-px, 340px) * var(--s)));
    aspect-ratio: var(--stage-ratio, 320 / 214);
  }
  /* narrow cards (#235): the name sits a fixed way below the core, the stage shrinks – keep room for it above the values */
  .radial:not(.inner) .stage { --name-room: 62px; min-height: calc(var(--name-room) * var(--s) / var(--below, 0.346)); }
  .radial:not(.inner) .stage.img-contain { --name-room: 72px; }
  .core {
    position: absolute;
    left: 50%;
    top: var(--core-top, 65.4%);
    width: var(--core-w, 46%);
    aspect-ratio: 1;
    transform: translate(-50%, -50%);
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  /* glow around the room icon / picture (#152): soft = neutral (default), theme = primary colour, none = off */
  .core::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 50%;
    pointer-events: none;
    background: radial-gradient(circle, color-mix(in srgb, var(--glow-c) var(--glow-a), transparent) 0%,
      color-mix(in srgb, var(--glow-c) var(--glow-b), transparent) 45%, transparent 70%);
  }
  .glow-soft .core::after { --glow-c: var(--primary-text-color); --glow-a: 12%; --glow-b: 4%; }
  .glow-theme .core::after { --glow-c: var(--arc-glow-color, var(--primary-color)); --glow-a: 22%; --glow-b: 8%; }
  .glow-none .core::after { display: none; }
  .core > * {
    position: relative;
    z-index: 1;
  }
  @media (prefers-reduced-motion: reduce) {
    .core::before,
    .core::after {
      transition: none;
    }
  }
  .core-icon {
    --mdc-icon-size: calc(68px * var(--s));
    color: var(--primary-text-color);
    opacity: 0.9;
    -webkit-mask-image: radial-gradient(circle, #000 40%, transparent 80%);
    mask-image: radial-gradient(circle, #000 40%, transparent 80%);
  }
  /* a photo instead of the icon fades out the same way */
  .core-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    border-radius: 50%;
    -webkit-mask-image: radial-gradient(circle, #000 38%, transparent 70%);
    mask-image: radial-gradient(circle, #000 38%, transparent 70%);
  }
  /* contain (default): the whole picture, scaled into the middle – product shots, cut-out PNGs */
  .core-img.fit-contain {
    width: 60%;
    height: 60%;
    object-fit: contain;
    border-radius: 0;
    -webkit-mask-image: radial-gradient(closest-side, #000 72%, transparent 100%);
    mask-image: radial-gradient(closest-side, #000 72%, transparent 100%);
  }
  .stage.img-contain .r-name {
    top: calc(var(--core-top, 65.4%) + 50px * var(--s));
  }
  .r-name {
    position: absolute;
    left: 50%;
    top: calc(var(--core-top, 65.4%) + 40px * var(--s));
    transform: translateX(-50%);
    max-width: 44%;
    font-size: calc(var(--arc-name-size, 15px) * var(--s));
    font-weight: 500;
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  /* half circle: nothing beside the name – a long one needs the whole width (#235) */
  .arc-180 .r-name { max-width: 96%; }
  /* ---------- arcs 270° / 360°: the values live inside the stage ---------- */
  .radial-card .radial.inner {
    grid-template-areas: 'stage' !important;
    grid-template-columns: 1fr !important;
    justify-items: center !important;
  }
  /* 360° (and the XL ring): values in the core under a smaller icon */
  .core { flex-direction: column; }
  .inner-core .core-icon { --mdc-icon-size: calc(46px * var(--s)); }
  .inner-core .core-img.fit-contain { width: 44%; height: 44%; }
  .core-vals {
    --arc-value-size: 20px;
    --arc-value2-size: 14px;
    text-align: center;
  }
  .core-vals .vals { flex-wrap: nowrap; justify-content: center; gap: 2px calc(10px * var(--s)); margin-top: 0; }
  .core-vals .sub { display: none; }
  .core-vals .hi { --mdc-icon-size: calc(14px * var(--s)); margin-right: 2px; }
  .core-vals .hi.hi2 { --mdc-icon-size: calc(12px * var(--s)); }
  .inner-core .r-name, .inner-core .stage.img-contain .r-name { top: calc(var(--core-top, 50%) + 58px * var(--s)); }

  /* ---------- shape: halo – round background that fades into the dashboard ---------- */
  /* the theme's own background/glass stays; a mask turns the rectangle into a soft oval around the content */
  /* the theme's own card (background, glass) is drawn as a separate layer behind the content and masked to a
     soft oval – the content itself is not masked, circles and texts may reach over the fade-out */
  .halo-wrap {
    position: relative;
    height: 100%;
  }
  ha-card.halo-bg {
    position: absolute;
    inset: 0;
    height: auto;
    padding: 0;
    box-shadow: none;
    pointer-events: none;
    -webkit-mask-image: radial-gradient(farthest-side, #000 68%, rgba(0, 0, 0, 0.5) 85%, transparent 100%);
    mask-image: radial-gradient(farthest-side, #000 68%, rgba(0, 0, 0, 0.5) 85%, transparent 100%);
    -webkit-mask-size: min(100%, calc(var(--stage-px, 340px) * var(--s) + 140px)) 100%;
    mask-size: min(100%, calc(var(--stage-px, 340px) * var(--s) + 140px)) 100%;
    -webkit-mask-position: center;
    mask-position: center;
    -webkit-mask-repeat: no-repeat;
    mask-repeat: no-repeat;
  }
  /* soft (default, #114): no opaque plateau, the disc fades from the middle like a glow and is half transparent –
     on dark-tinted cards over bright wallpapers a light shadow instead of a dark blotch; themes can set the strength */
  .halo-soft ha-card.halo-bg {
    opacity: var(--arc-halo-opacity, 0.5);
    -webkit-mask-image: radial-gradient(farthest-side, #000 0%, rgba(0, 0, 0, 0.75) 30%, rgba(0, 0, 0, 0.4) 58%, rgba(0, 0, 0, 0.12) 80%, transparent 100%);
    mask-image: radial-gradient(farthest-side, #000 0%, rgba(0, 0, 0, 0.75) 30%, rgba(0, 0, 0, 0.4) 58%, rgba(0, 0, 0, 0.12) 80%, transparent 100%);
  }
  .halo-body {
    position: relative;
    height: 100%;
    box-sizing: border-box;
    padding: calc(16px * var(--s)) calc(18px * var(--s));
    container-type: inline-size;
    color: var(--primary-text-color);
  }
  /* halo: always centred (values below or inside the stage), never values-left */
  .shape-halo .radial {
    grid-template-areas: 'stage' 'vals' !important;
    grid-template-columns: minmax(0, 1fr) !important;
    justify-items: center !important;
  }
  .shape-halo .radial.inner { grid-template-areas: 'stage' !important; }
  .shape-halo .r-vals { align-items: center !important; text-align: center !important; }
  .shape-halo .r-vals .vals { justify-content: center !important; }

  /* flip trigger above the room icon (halo): quiet when all is fine, glows in the alert colour */
  .flip {
    position: absolute;
    left: 50%;
    top: 2%;
    transform: translateX(-50%);
    z-index: 2;
    width: calc(36px * var(--s));
    height: calc(36px * var(--s));
    padding: 0;
    border: none;
    border-radius: 50%;
    background: none;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--secondary-text-color);
    opacity: 0.45;
    -webkit-tap-highlight-color: transparent;
    transition: opacity 150ms ease, transform 150ms ease;
    --mdc-icon-size: calc(18px * var(--s));
  }
  .flip:hover, .flip:focus-visible { opacity: 0.9; outline: none; }
  .flip.lvl-warn, .flip.lvl-crit { opacity: 1; color: var(--lvl); filter: drop-shadow(0 0 5px color-mix(in srgb, var(--lvl) 70%, transparent)); }
  .core .flip { position: absolute; }
  @media (prefers-reduced-motion: reduce) { .flip { transition: none; } }

  .orb {
    position: absolute;
    left: var(--x);
    top: var(--y);
    transform: translate(-50%, calc(-24px * var(--s)));
  }
  .stage .chip {
    flex-direction: column;
    gap: 2px;
    width: calc(76px * var(--s));
    min-height: 0;
    padding: 0;
    background: none;
    border-radius: 0;
    color: var(--primary-text-color);
    font-size: calc(11px * var(--s));
  }
  .stage .chip > ha-icon,
  .stage .chip > ha-state-icon {
    --mdc-icon-size: calc(22px * var(--s));
    width: calc(48px * var(--s));
    height: calc(48px * var(--s));
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: radial-gradient(circle, color-mix(in srgb, var(--chip-color) 30%, transparent) 0%,
      color-mix(in srgb, var(--chip-color) 11%, transparent) 58%, transparent 74%);
  }
  /* picture instead of the icon (a real device photo) – same circle, image fitted inside */
  .chip > .pic {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
  }
  .chip > .pic img { max-width: 100%; max-height: 100%; object-fit: contain; display: block; }
  /* image_style – mono: quiet grey like the rest; icon: the picture's outline filled with the icon colour */
  .chip > .pic .pic-mask { display: none; }
  .chip > .pic.style-mono img { filter: grayscale(1) contrast(1.05) brightness(1.15); opacity: 0.88; }
  .chip > .pic.style-icon img { display: none; }
  .chip > .pic.style-icon .pic-mask {
    display: block;
    width: 74%;
    height: 74%;
    background: var(--chip-color, var(--primary-text-color));
    -webkit-mask: var(--pic) center / contain no-repeat;
    mask: var(--pic) center / contain no-repeat;
  }
  .chip > .pic.style-icon.broken .pic-mask { display: none; }
  .core-img.style-mono { filter: grayscale(1) contrast(1.05) brightness(1.15); opacity: 0.9; }
  .core-img.core-mask, .core-img.core-mask.fit-contain, .core-img.core-mask.fit-cover {
    display: block;
    background: var(--primary-text-color);
    opacity: 0.9;
    -webkit-mask: var(--pic) center / contain no-repeat;
    mask: var(--pic) center / contain no-repeat;
  }
  /* picture not found: the icon steps in */
  .chip > .pic .pic-fb { display: none; }
  .chip > .pic.broken img { display: none; }
  .chip > .pic.broken .pic-fb { display: inline-flex; --mdc-icon-size: calc(22px * var(--s)); }
  .stage .chip > .pic {
    width: calc(48px * var(--s));
    height: calc(48px * var(--s));
    border-radius: 50%;
    background: radial-gradient(circle, color-mix(in srgb, var(--chip-color) 30%, transparent) 0%,
      color-mix(in srgb, var(--chip-color) 11%, transparent) 58%, transparent 74%);
  }
  /* a photo needs no grey halo: the glow only appears when it says something (colour rule, active, flow) */
  .stage .chip > .pic img { max-width: 74%; max-height: 74%; filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.35)); }
  /* mono must win over the drop shadow above (same specificity, so it comes after) */
  .stage .chip > .pic.style-mono img { filter: grayscale(1) brightness(1.25) contrast(0.9) drop-shadow(0 2px 4px rgba(0, 0, 0, 0.35)); opacity: 0.8; }
  .stage.dense .chip > .pic { width: calc(40px * var(--s)); height: calc(40px * var(--s)); }

  /* while working only the pulse speaks – in rest the normal calm glow, like every icon */
  .stage .chip.pulsing > :is(ha-icon, ha-state-icon, .pic) { background: none; }
  .chip.pulsing { --chip-color: var(--arc-working-color, var(--arc-warm-color, rgb(214, 140, 96))); }
  .chip.pulsing > :is(ha-icon, ha-state-icon) { color: var(--chip-color); }
  /* the glow behind the icon pulses outward (copper while working), then rests */
  .chip > .ring { display: none; }
  .stage .chip { position: relative; }
  .stage .chip > .ring {
    display: block;
    position: absolute;
    top: 0;
    left: 50%;
    width: calc(48px * var(--s));
    height: calc(48px * var(--s));
    margin-left: calc(-24px * var(--s));
    border-radius: 50%;
    background: radial-gradient(circle, color-mix(in srgb, var(--chip-color) 55%, transparent) 0%,
      color-mix(in srgb, var(--chip-color) 20%, transparent) 50%, transparent 72%);
    opacity: 0;
    pointer-events: none;
    will-change: transform, opacity;
    animation: arc-flow-pulse 5s ease-out infinite;
  }
  .stage.dense .chip > .ring { width: calc(40px * var(--s)); height: calc(40px * var(--s)); margin-left: calc(-20px * var(--s)); }
  /* about 2 s pulse, then about 3 s rest */
  @keyframes arc-flow-pulse {
    0% { transform: scale(0.6); opacity: 0; }
    12% { opacity: 1; }
    42% { transform: scale(1.45); opacity: 0; }
    100% { transform: scale(1.45); opacity: 0; }
  }
  @media (prefers-reduced-motion: reduce) {
    .stage .chip > .ring { animation: none; opacity: 0.7; transform: scale(1.1); }
  }

  .stage .chip .cb {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 3px;
    max-width: calc(76px * var(--s));
    overflow: hidden;
    white-space: nowrap;
  }
  .stage .chip .cb > * {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .stage .chip .segs {
    display: none;
  }
  .stage .chip .txt,
  .stage .chip .txt-l,
  .stage .chip .txt-r {
    display: inline;
  }
  .stage .chip .sig {
    --mdc-icon-size: 14px;
  }
  .chip .sig > * { color: inherit; }
  .stage .chip.unavailable {
    background: none;
  }
  .stage.dense .chip > ha-icon,
  .stage.dense .chip > ha-state-icon {
    --mdc-icon-size: calc(19px * var(--s));
    width: calc(40px * var(--s));
    height: calc(40px * var(--s));
  }
  .stage.dense .orb {
    transform: translate(-50%, calc(-20px * var(--s)));
  }
  .stage.dense .chip {
    width: calc(64px * var(--s));
    font-size: calc(10px * var(--s));
  }
  .chip.more {
    width: 48px;
  }
  .more-c {
    width: calc(44px * var(--s));
    height: calc(44px * var(--s));
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    background: var(--arc-chip-background);
  }
  .more-c.warn { color: var(--arc-color-warn); }
  .more-c.crit { color: var(--arc-color-crit); }
  .r-more {
    justify-content: center;
  }
  .n-only,
  .m-only {
    display: none;
  }

  /* segments: one bar per member, fill height = value (concept §7.2) */
  .segs {
    display: inline-flex;
    align-items: flex-end;
    gap: 3px;
    height: 18px;
  }

  .seg {
    width: 5px;
    height: 18px;
    border-radius: 2px;
    background: linear-gradient(to top, var(--seg-color) var(--seg-fill), var(--arc-segment-off) var(--seg-fill));
  }

  .seg.na {
    background: none;
    box-sizing: border-box;
    border: 1px dashed var(--arc-color-crit);
  }

  .warning {
    color: var(--arc-color-crit);
    font-size: var(--ha-font-size-s, 12px);
  }

  /* ---------- diagnostics ---------- */

  .issues {
    margin-top: 12px;
    font-size: var(--ha-font-size-s, 12px);
    color: var(--arc-color-warn);
  }

  .issues summary {
    cursor: pointer;
  }

  .issues ul {
    margin: 6px 0 0;
    padding-left: 18px;
    color: var(--secondary-text-color);
  }

  .issues code {
    color: var(--primary-text-color);
  }

  @media (prefers-reduced-motion: reduce) {
    .chip {
      transition: none;
    }
  }

  /* media: the title is long – one line, clipped; paused cover a little faded */
  .chip .txt.media-t { max-width: calc(110px * var(--s)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .chip.media-paused .pic { opacity: 0.6; }

  /* overview ⇄ details: the room icon is the switch */
  .core.tappable { cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .core.tappable:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 4px; border-radius: 50%; }
  .core > .core-more {
    position: absolute; right: 6%; top: 6%; z-index: 2;
    padding: 0 calc(6px * var(--s)); border-radius: 999px;
    font-size: calc(11px * var(--s)); line-height: calc(18px * var(--s));
    color: var(--secondary-text-color); background: color-mix(in srgb, var(--primary-text-color) 10%, transparent);
  }
  .stage .orb { animation: arc-orb-in 0.25s ease-out; }
  @keyframes arc-orb-in { from { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .stage .orb { animation: none; } }

  /* confirm: the first tap arms – the text asks for the second one */
  .chip .txt-l.armed { color: var(--arc-color-warn); font-weight: 600; }

  /* presence: a small person mark at the room icon (core: top right of the circle) */
  .occ { color: var(--arc-color-active); --mdc-icon-size: calc(16px * var(--s)); opacity: 0.9; }
  .head .occ { margin-left: 4px; }
  .core > .occ { position: absolute; left: 6%; top: 6%; z-index: 2; --mdc-icon-size: calc(18px * var(--s)); }

  /* safety alarm (smoke, CO, gas, water): the one place the card is loud */
  .alarm-banner {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: calc(6px * var(--s));
    width: fit-content;
    max-width: calc(100% - 24px);
    margin: calc(10px * var(--s)) auto calc(4px * var(--s));
    padding: calc(5px * var(--s)) calc(14px * var(--s));
    border: none;
    border-radius: 999px;
    background: var(--arc-color-crit);
    color: #fff;
    font: inherit;
    font-size: calc(14px * var(--s));
    position: relative;
    z-index: 3;
    cursor: pointer;
    animation: arc-alarm 1.6s ease-in-out infinite;
  }
  .alarm-banner ha-icon { --mdc-icon-size: calc(18px * var(--s)); }
  .alarm-banner .ab-what { font-weight: 600; }
  .alarm-banner .ab-where { opacity: 0.9; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  ha-card.alarm { box-shadow: 0 0 0 2px var(--arc-color-crit), 0 0 18px color-mix(in srgb, var(--arc-color-crit) 45%, transparent); }
  /* a red glow, not a ring: a ring ran through the texts of the circles and through long room names */
  .alarm .core::after { display: block; --glow-c: var(--arc-color-crit); --glow-a: 60%; --glow-b: 26%; }
  .alarm .core-icon { color: var(--arc-color-crit); }
  @keyframes arc-alarm {
    50% { opacity: 0.7; }
  }
  @media (prefers-reduced-motion: reduce) {
    .alarm-banner { animation: none; }
  }
`;

// ---------- density (concept §6.1): size auto = container queries, s/m/l/xl = fixed ----------
// The same rule bodies serve both: under `.size-auto` inside a container query, under `.size-x` always.

/** XL – wide radial: values left, circle right */
const ruleXL = (p: string): string => `
  ${p} .radial { grid-template-areas: 'vals stage'; grid-template-columns: 1fr minmax(280px, calc(var(--stage-px, 340px) * var(--s))); align-items: center; justify-items: stretch; }
  ${p} .r-vals { align-items: flex-start; text-align: left; align-self: start; }
  ${p} .r-vals .vals { justify-content: flex-start; }`;

/** L and wider: the narrow-arc helpers stay hidden */
const ruleNotS = (p: string): string => `
  ${p} .orb.w-hide { display: none; }`;

/** M – target subscripts, long chip texts and a device card's model line disappear; the hint line stays (#235) */
const ruleM = (p: string): string => `
  ${p} .sub, ${p} .chip .txt-l, ${p} .d-info { display: none; }${reshowStage(p)}`;

/** radial circles keep their short label even when chip texts are hidden */
const reshowStage = (p: string): string => `
  ${p} .stage .chip .txt, ${p} .stage .chip .txt-l:not(.t-long), ${p} .stage .chip .txt-r { display: inline; }`;

/** S – signal only: secondary values and chip texts disappear; radial shows 2 circles + "+n"; the line says only the
 *  most important yellow or red (#235) – a warning never disappears because the card is small */
const ruleS = (p: string): string => `
  ${p} .big2, ${p} .hi2, ${p} .chip .txt { display: none; }
  ${p} .big { font-size: calc(24px * var(--s)); }
  ${p} .chip { padding: 0 10px; }
  ${p} .r-insight:not(.risk-raised, .risk-high), ${p} .r-insight > :not(.st:first-child, .s-more) { display: none; }
  ${p} .s-more { display: inline; }${reshowStage(p)}`;

/** narrow radial: second set of positions, overflow helpers */
const ruleNarrowRadial = (p: string): string => `
  ${p} .orb { left: var(--xs); top: var(--ys); }
  ${p} .orb.n-hide, ${p} .w-only { display: none; }
  ${p} .orb.w-hide, ${p} .n-only { display: block; }
  ${p} .ov.n-only { display: contents; }`;

/** a phone: many circles would cover each other's labels – some move into "+n" (only cards with more than five have --xm) */
const ruleMidRadial = (p: string): string => `
  ${p} .orb { left: var(--xm, var(--x)); top: var(--ym, var(--y)); }
  ${p} .orb.m-hide, ${p} .w-only { display: none; }
  ${p} .m-only { display: block; }
  ${p} .ov.m-only { display: contents; }`;

function sizeRules(): string {
  const a = ':is(ha-card, .halo-body).size-auto';
  return [
    // auto: by the card's own width
    `@container (min-width: 560px) { ${ruleXL(a)} }`,
    // the widths are the inside of the card: 204 px = a card of about 240 px. L as long as it fits (#235), then S
    `@container (min-width: 204px) { ${ruleNotS(a)} }`,
    `@container (min-width: 204px) and (max-width: 280px) { ${ruleMidRadial(a)} }`,
    `@container (max-width: 203.98px) { ${ruleM(a)} ${ruleNarrowRadial(a)} ${ruleS(a)} }`,
    // fixed sizes
    ruleXL(':is(ha-card, .halo-body).size-xl') + ruleNotS(':is(ha-card, .halo-body).size-xl'),
    ruleNotS(':is(ha-card, .halo-body).size-l'),
    ruleNotS(':is(ha-card, .halo-body).size-m') + ruleM(':is(ha-card, .halo-body).size-m'),
    ruleM(':is(ha-card, .halo-body).size-s') + ruleS(':is(ha-card, .halo-body).size-s') + ruleNarrowRadial(':is(ha-card, .halo-body).size-s'),
  ].join('\n');
}

export const cardStyles: CSSResult[] = [baseStyles, unsafeCSS(sizeRules())];

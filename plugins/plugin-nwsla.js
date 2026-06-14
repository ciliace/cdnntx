import { LitElement, html, css } from 'https://cdn.jsdelivr.net/gh/lit/dist@2/all/lit-all.min.js';

class NWSla extends LitElement {

  static getMetaConfig() {
    return {
      controlName: 'SLA Tracker',
      fallbackDisableSubmit: false,
      description: 'SLA Tracker with visual urgency states and modes: Countdown, Split, Pill, Card',
      iconUrl: 'https://ciliace.github.io/cdnntx/images/icons/icon-nwslacountdown.svg',
      groupName: 'Visual',
      version: '1.2',
      properties: {
        deadline: {
          type: 'string',
          title: 'Deadline',
          description: 'SLA deadline in ISO 8601 format (e.g. 2026-06-14T15:00:00)',
          required: true,
          defaultValue: ''
        },
        warningThreshold: {
          type: 'number',
          title: 'Warning Threshold',
          description: 'Hours before deadline to enter warning state',
          defaultValue: 24,
          minimum: 1,
          maximum: 720
        },
        displayMode: {
          type: 'string',
          title: 'Display Mode',
          description: 'Visual layout: Countdown | Split | Pill | Card',
          enum: ['Countdown', 'Split', 'Pill', 'Card'],
          defaultValue: 'Countdown'
        },
        label: {
          type: 'string',
          title: 'Label',
          description: 'Optional title shown in the header. Leave empty to hide the header entirely.',
          defaultValue: '',
          maxLength: 80
        },
        showDeadline: {
          type: 'boolean',
          title: 'Show Deadline',
          description: 'Display the due date and UTC line below the countdown',
          defaultValue: true
        },
        minWidth: {
          type: 'string',
          title: 'Min Width',
          description: 'Minimum width in px or % (e.g. "300px", "50%").',
          defaultValue: '',
          maxLength: 20
        },
        locale: {
          type: 'string',
          title: 'Locale',
          description: 'Locale for date/time display (e.g. "en-US", "fr-FR"). Defaults to browser locale.',
          defaultValue: '',
          maxLength: 20
        },
        timeZone: {
          type: 'string',
          title: 'Time Zone',
          description: 'Time zone for local time display (e.g. "Europe/London", "UTC").',
          defaultValue: '',
          maxLength: 50
        },
        borderMode: {
          type: 'string',
          title: 'Border',
          description: 'Border style: Standard | Left | Right | None',
          enum: ['Standard', 'Left', 'Right', 'None'],
          defaultValue: 'Standard'
        },
        background: {
          type: 'string',
          title: 'Background Color',
          description: 'CSS color override for background. Leave empty to use status default.',
          defaultValue: '',
          maxLength: 40
        },
        digitAlign: {
          type: 'string',
          title: 'Digit Alignment',
          description: 'Horizontal alignment of digit blocks: Left | Center | Right',
          enum: ['Left', 'Center', 'Right'],
          defaultValue: 'Left'
        },
        hideFieldLabel: {
          type: 'boolean',
          title: 'Hide Field Label',
          description: 'When enabled, hides the Nintex-rendered field label above this control.',
          defaultValue: false
        },
        slaValue: {
          type: 'object',
          title: 'SLA Status',
          description: 'Emitted output: status, remaining hours, completion %, isOverdue flag',
          isValueField: true,
          properties: {
            status:           { type: 'string',  title: 'Status' },
            remainingHours:   { type: 'number',  title: 'Remaining Hours' },
            percentRemaining: { type: 'number',  title: 'Percent Time Remaining' },
            isOverdue:        { type: 'boolean', title: 'Is Overdue' }
          }
        }
      },
      standardProperties: {
        fieldLabel: true,
        description: true,
        readOnly: false,
        required: false,
        visibility: true
      }
    };
  }

  static get properties() {
    return {
      deadline:         { type: String },
      warningThreshold: { type: Number },
      displayMode:      { type: String },
      label:            { type: String },
      minWidth:         { type: String },
      locale:           { type: String },
      timeZone:         { type: String },
      showDeadline:     { type: Boolean },
      borderMode:       { type: String },
      background:       { type: String },
      digitAlign:       { type: String },
      hideFieldLabel:   { type: Boolean },
      slaValue:         { type: Object },
      _remaining:       { state: true },
      _totalMs:         { state: true }
    };
  }

  constructor() {
    super();
    this.deadline          = '';
    this.warningThreshold  = 24;
    this.displayMode       = 'Countdown';
    this.label             = '';
    this.showDeadline      = true;
    this.minWidth          = '';
    this.locale            = '';
    this.timeZone          = '';
    this.borderMode        = 'Standard';
    this.background        = '';
    this.digitAlign        = 'Left';
    this.hideFieldLabel    = false;
    this.slaValue          = null;
    this._remaining        = null;
    this._totalMs          = null;
    this._timer            = null;
    // Emit tracking — only notify Nintex when status changes, never from tick
    this._lastEmittedStatus  = null;
    this._lastEmittedOverdue = null;
  }

  connectedCallback() {
    super.connectedCallback();
    this._startTimer();
    requestAnimationFrame(() => this._syncFieldLabel());
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._stopTimer();
  }

  // ── Timer management ────────────────────────────────────────────
  // Timer interval adapts to precision needed:
  // > 1 hour remaining  → update every 60s (no seconds shown)
  // 1 hour → 1 min      → update every 60s (no seconds shown)
  // < 1 min             → update every 1s  (seconds shown)
  _startTimer() {
    this._stopTimer();
    this._tick();
    const interval = this._timerInterval();
    this._timer = setInterval(() => {
      this._tick();
      // Re-evaluate interval when precision boundary is crossed
      const newInterval = this._timerInterval();
      if (newInterval !== this._currentInterval) {
        this._startTimer(); // restart with new interval
      }
    }, interval);
    this._currentInterval = interval;
  }

  _stopTimer() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }

  _timerInterval() {
    if (this._remaining === null) return 60000;
    const absMs = Math.abs(this._remaining);
    // Show seconds only when < 1 minute remaining or < 1 minute overdue
    return absMs < 60000 ? 1000 : 60000;
  }

  // ── Core tick — display only, NO Nintex emit ─────────────────────
  // This is the key best-practice fix: the timer only updates internal
  // display state. Nintex is notified separately only on status change.
  _tick() {
    if (!this.deadline) { this._remaining = null; this.requestUpdate(); return; }
    const due = new Date(this.deadline).getTime();
    if (isNaN(due)) { this._remaining = null; this.requestUpdate(); return; }
    const now = Date.now();
    if (this._totalMs === null) this._totalMs = due - now;
    this._remaining = due - now;
    this.requestUpdate(); // display update only
  }

  // ── Nintex emit — called from updated() only, on status change ───
  // Completely decoupled from the tick. updated() is the correct LitElement
  // lifecycle hook for side effects after a render cycle completes.
  _emitIfStatusChanged() {
    const currentStatus  = this._status;
    const currentOverdue = this._remaining !== null && this._remaining <= 0;
    if (
      currentStatus  === this._lastEmittedStatus &&
      currentOverdue === this._lastEmittedOverdue
    ) return;
    this._lastEmittedStatus  = currentStatus;
    this._lastEmittedOverdue = currentOverdue;
    this.dispatchEvent(new CustomEvent('ntx-value-change', {
      bubbles: true, cancelable: false, composed: true,
      detail: {
        status:           currentStatus,
        remainingHours:   this._remaining === null ? 0 : Math.max(0, this._remaining / 3600000),
        percentRemaining: this._pct,
        isOverdue:        currentOverdue
      }
    }));
  }

  updated(changed) {
    // Restart timer and reset totals when deadline changes
    if (changed.has('deadline')) {
      this._totalMs = null;
      this._lastEmittedStatus  = null;
      this._lastEmittedOverdue = null;
      this._startTimer();
    }
    if (changed.has('hideFieldLabel')) {
      this._syncFieldLabel();
    }
    // Emit to Nintex here — after render, decoupled from tick
    // slaValue changes come back as updated() too, but the status
    // guard prevents re-emitting the same value → no loop
    if (this._remaining !== null) {
      this._emitIfStatusChanged();
    }
  }

  // ── Smart precision format ───────────────────────────────────────
  // Days + hours: always shown
  // Minutes: shown when < 1 hour remaining/overdue
  // Seconds: shown only when < 1 minute remaining/overdue
  _smartFormat(ms) {
    if (ms === null) return null;
    const abs     = Math.abs(Math.floor(ms / 1000));
    const overdue = ms <= 0;
    const d = Math.floor(abs / 86400);
    const h = Math.floor((abs % 86400) / 3600);
    const m = Math.floor((abs % 3600) / 60);
    const s = abs % 60;
    // Precision tiers based on absolute remaining time
    const showMinutes = abs < 3600;   // < 1 hour
    const showSeconds = abs < 60;     // < 1 minute
    return { overdue, d, h, m, s, showMinutes, showSeconds };
  }

  _bool(v, defaultVal = true) {
    if (v === undefined || v === null) return defaultVal;
    if (typeof v === 'boolean') return v;
    return v !== 'false' && v !== '0' && v !== '';
  }

  get _status() {
    if (this._remaining === null) return 'unknown';
    if (this._remaining <= 0) return 'overdue';
    const hoursLeft = this._remaining / 3600000;
    return hoursLeft <= (this.warningThreshold || 24) ? 'warning' : 'ok';
  }

  get _pct() {
    if (this._remaining === null || this._remaining <= 0) return 0;
    if (!this._totalMs || this._totalMs <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round((this._remaining / this._totalMs) * 100)));
  }

  _pad(n) { return String(Math.abs(n)).padStart(2, '0'); }

  _formatDueDate() {
    if (!this.deadline) return '';
    const due = new Date(this.deadline);
    if (isNaN(due)) return this.deadline;
    const locale   = this.locale   || undefined;
    const timeZone = this.timeZone || undefined;
    try {
      return new Intl.DateTimeFormat(locale, {
        weekday: 'long', year: 'numeric', month: 'long',
        day: 'numeric', hour: '2-digit', minute: '2-digit',
        ...(timeZone ? { timeZone, timeZoneName: 'short' } : {})
      }).format(due);
    } catch (_) { return due.toLocaleString(locale); }
  }

  _formatDueDateUTC() {
    if (!this.deadline) return '';
    const due = new Date(this.deadline);
    if (isNaN(due)) return '';
    const locale = this.locale || undefined;
    try {
      return new Intl.DateTimeFormat(locale, {
        year: 'numeric', month: 'short', day: 'numeric',
        hour: '2-digit', minute: '2-digit',
        timeZone: 'UTC', timeZoneName: 'short'
      }).format(due);
    } catch (_) { return due.toUTCString(); }
  }

  _outerStyle() {
    const parts = [];
    if (this.minWidth)   parts.push(`min-width:${this.minWidth}`);
    if (this.background) parts.push(`--c-bg:${this.background}`);
    const alignMap = { left: 'flex-start', center: 'center', right: 'flex-end' };
    parts.push(`--dig-align:${alignMap[(this.digitAlign || 'left').toLowerCase()] || 'flex-start'}`);
    return parts.join(';');
  }

  _borderStyle() {
    const bm = (this.borderMode || 'standard').toLowerCase();
    if (bm === 'none')  return 'border:none';
    if (bm === 'left')  return 'border:none;border-left:3px solid var(--c-bd);border-radius:0 12px 12px 0';
    if (bm === 'right') return 'border:none;border-right:3px solid var(--c-bd);border-radius:12px 0 0 12px';
    return '';
  }

  _syncFieldLabel() {
    const hide = this._bool(this.hideFieldLabel, false);
    let el = this.parentElement;
    for (let i = 0; i < 4 && el; i++) {
      const labels = el.querySelectorAll(':scope > label, :scope > [class*="label" i], :scope > [class*="Label"]');
      if (labels.length) {
        labels.forEach(l => { l.style.display = hide ? 'none' : ''; });
        return;
      }
      el = el.parentElement;
    }
  }

  // ── Smart digit blocks renderer ──────────────────────────────────
  _renderDigits(f, cls = {}) {
    if (!f) return '';
    const c = { block: 'digit-block', val: 'digit-val', unit: 'digit-unit', sep: 'colon', ...cls };
    const blocks = [];
    // Days — always shown
    blocks.push(html`<div class="${c.block}"><span class="${c.val}">${f.d}</span><span class="${c.unit}">days</span></div>`);
    // Hours — always shown
    if (blocks.length) blocks.push(html`<span class="${c.sep}"> </span>`);
    blocks.push(html`<div class="${c.block}"><span class="${c.val}">${this._pad(f.h)}</span><span class="${c.unit}">hrs</span></div>`);
    // Minutes — shown when < 1 hour
    if (f.showMinutes) {
      blocks.push(html`<span class="${c.sep}">:</span>`);
      blocks.push(html`<div class="${c.block}"><span class="${c.val}">${this._pad(f.m)}</span><span class="${c.unit}">min</span></div>`);
    }
    // Seconds — shown when < 1 minute
    if (f.showSeconds) {
      blocks.push(html`<span class="${c.sep}">:</span>`);
      blocks.push(html`<div class="${c.block}"><span class="${c.val}">${this._pad(f.s)}</span><span class="${c.unit}">sec</span></div>`);
    }
    return blocks;
  }

  static get styles() {
    return css`
      :host { display: block; width: 100%; font-family: var(--ntx-form-theme-font-family, system-ui, -apple-system, sans-serif); box-sizing: border-box; }
      *, *::before, *::after { box-sizing: inherit; }

      .ok {
        --c-bg:  color-mix(in srgb, var(--ntx-form-theme-color-primary, #3b82f6) 8%, white);
        --c-bd:  color-mix(in srgb, var(--ntx-form-theme-color-primary, #3b82f6) 35%, white);
        --c-txt: var(--ntx-form-theme-color-primary, #1d4ed8);
        --c-val: var(--ntx-form-theme-color-primary, #1e40af);
        --c-sub: var(--ntx-form-theme-color-primary, #2563eb);
        --c-bar: var(--ntx-form-theme-color-primary, #3b82f6);
        --c-glow: color-mix(in srgb, var(--ntx-form-theme-color-primary, #3b82f6) 30%, transparent);
      }
      .warning { --c-bg:#fffbeb; --c-bd:#fcd34d; --c-txt:#92400e; --c-val:#92400e; --c-sub:#d97706; --c-bar:#f59e0b; --c-glow:rgba(245,158,11,.35); }
      .overdue { --c-bg:#fef2f2; --c-bd:#fca5a5; --c-txt:#b91c1c; --c-val:#b91c1c; --c-sub:#ef4444; --c-bar:#ef4444; --c-glow:rgba(239,68,68,.4); }
      .unknown { --c-bg:var(--ntx-form-theme-color-background,#f9fafb); --c-bd:var(--ntx-form-theme-color-field-border,#e5e7eb); --c-txt:#9ca3af; --c-val:#6b7280; --c-sub:#9ca3af; --c-bar:#d1d5db; --c-glow:transparent; }

      @keyframes pulse-glow { 0%,100% { box-shadow:0 0 0 0 var(--c-glow); } 50% { box-shadow:0 0 0 6px var(--c-glow); } }

      /* Countdown */
      .cd-root { border-radius:12px; padding:18px 20px 14px; border:1.5px solid var(--c-bd); background:var(--c-bg); transition:border-color .4s,background .4s; width:100%; }
      .warning .cd-root, .overdue .cd-root { animation:pulse-glow 2.4s ease infinite; }
      .cd-header { display:flex; align-items:center; justify-content:space-between; margin-bottom:14px; }
      .cd-label  { font-size:11px; font-weight:700; letter-spacing:.08em; text-transform:uppercase; color:var(--c-txt); }
      .cd-badge  { font-size:10px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; padding:2px 8px; border-radius:999px; color:#fff; background:var(--c-val); }
      .cd-digits { display:flex; align-items:flex-end; gap:4px; margin-bottom:14px; flex-wrap:wrap; justify-content:var(--dig-align,flex-start); }
      .digit-block { display:flex; flex-direction:column; align-items:center; }
      .digit-val   { font-size:clamp(26px,5vw,38px); font-weight:800; line-height:1; font-variant-numeric:tabular-nums; letter-spacing:-.02em; color:var(--c-val); min-width:46px; text-align:center; transition:color .4s; }
      .digit-unit  { font-size:10px; color:#9ca3af; text-transform:uppercase; letter-spacing:.06em; margin-top:3px; }
      .colon       { font-size:26px; font-weight:700; color:#d1d5db; line-height:1.15; padding-bottom:14px; }
      .cd-empty-txt { font-size:13px; color:var(--c-sub); margin-bottom:10px; }
      .cd-footer   { display:flex; justify-content:space-between; font-size:11px; color:var(--c-sub); margin-top:10px; }
      .due-utc     { display:block; font-size:10px; color:#9ca3af; margin-top:2px; }

      /* Split */
      .split-root    { display:flex; align-items:stretch; border-radius:12px; overflow:hidden; border:1.5px solid var(--c-bd); width:100%; transition:border-color .4s; }
      .warning .split-root, .overdue .split-root { animation:pulse-glow 2.4s ease infinite; }
      .split-accent  { display:flex; flex-direction:column; align-items:center; justify-content:center; padding:18px 20px; min-width:76px; flex-shrink:0; background:var(--c-bar); color:#fff; transition:background .4s; }
      .split-icon    { font-size:26px; line-height:1; margin-bottom:5px; }
      .split-status-lbl { font-size:9px; font-weight:700; letter-spacing:.1em; text-transform:uppercase; opacity:.9; text-align:center; white-space:nowrap; }
      .split-content { display:flex; flex-direction:column; justify-content:center; padding:16px 20px; flex:1; min-width:0; background:var(--c-bg); transition:background .4s; }
      .split-digits  { display:flex; align-items:flex-end; gap:3px; flex-wrap:wrap; justify-content:var(--dig-align,flex-start); margin-bottom:6px; }
      .split-dblock  { display:flex; flex-direction:column; align-items:center; }
      .split-dval    { font-size:clamp(18px,3vw,26px); font-weight:800; line-height:1; font-variant-numeric:tabular-nums; letter-spacing:-.02em; color:var(--c-val); min-width:34px; text-align:center; transition:color .4s; }
      .split-dunit   { font-size:9px; color:#9ca3af; text-transform:uppercase; letter-spacing:.05em; margin-top:3px; }
      .split-colon   { font-size:20px; font-weight:700; color:#d1d5db; line-height:1.15; padding-bottom:11px; }
      .split-empty   { font-size:13px; color:var(--c-sub); }
      .split-due     { font-size:12px; color:var(--c-sub); line-height:1.5; }
      .split-due strong { display:block; font-size:13px; font-weight:600; color:var(--c-val); }

      /* Pill */
      .pill-root  { display:block; width:100%; }
      .pill       { display:flex; align-items:center; gap:10px; flex-wrap:wrap; border-radius:12px; padding:12px 18px; border:1.5px solid var(--c-bd); background:var(--c-bg); transition:border-color .4s,background .4s; }
      .warning .pill, .overdue .pill { animation:pulse-glow 2.4s ease infinite; }
      .pill-lbl   { font-size:11px; font-weight:700; letter-spacing:.07em; text-transform:uppercase; color:var(--c-txt); flex-shrink:0; }
      .pill-sep   { width:1px; height:22px; background:var(--c-bd); flex-shrink:0; }
      .pill-cd    { display:flex; align-items:flex-end; gap:2px; flex:1; justify-content:var(--dig-align,flex-start); }
      .pill-dblock { display:flex; flex-direction:column; align-items:center; }
      .pill-dval  { font-size:22px; font-weight:800; line-height:1; color:var(--c-val); font-variant-numeric:tabular-nums; min-width:30px; text-align:center; transition:color .4s; }
      .pill-dunit { font-size:8px; color:#9ca3af; text-transform:uppercase; letter-spacing:.04em; margin-top:2px; }
      .pill-colon { font-size:16px; font-weight:700; color:#d1d5db; padding-bottom:12px; }
      .pill-msg   { font-size:14px; font-weight:700; color:var(--c-val); flex:1; }
      .pill-due   { font-size:11px; color:var(--c-sub); width:100%; margin-top:2px; }

      /* Card */
      .card-root  { border-radius:14px; overflow:hidden; border:1.5px solid var(--c-bd); background:var(--c-bg); width:100%; transition:border-color .4s,background .4s; }
      .warning .card-root, .overdue .card-root { animation:pulse-glow 2.4s ease infinite; }
      .card-hd    { padding:12px 20px; border-bottom:1px solid var(--c-bd); display:flex; align-items:center; justify-content:space-between; }
      .card-hd-label { font-size:11px; font-weight:700; letter-spacing:.08em; text-transform:uppercase; color:var(--c-txt); }
      .card-badge { font-size:10px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; padding:2px 10px; border-radius:999px; color:#fff; background:var(--c-val); }
      .card-body  { padding:16px 20px 18px; }
      .card-due   { font-size:12px; color:#6b7280; margin-bottom:14px; line-height:1.5; }
      .card-due strong { display:block; font-size:13px; font-weight:600; color:var(--c-val); margin-top:2px; }
      .card-digits { display:flex; align-items:flex-end; gap:4px; margin-bottom:12px; flex-wrap:wrap; justify-content:var(--dig-align,flex-start); }
      .card-empty { font-size:13px; color:var(--c-sub); }
      .card-hint  { font-size:11px; color:var(--c-sub); margin-top:4px; }
    `;
  }

  /* ── MODE: countdown ── */
  _renderCountdown() {
    const s  = this._status;
    const f  = this._smartFormat(this._remaining);
    const showDl = this._bool(this.showDeadline);
    const due = showDl ? this._formatDueDate() : '';
    const utc = showDl ? this._formatDueDateUTC() : '';
    const lbl = this.label;
    return html`
      <div class="${s}" style="${this._outerStyle()}">
        <div class="cd-root" style="${this._borderStyle()}">
          ${lbl || s === 'warning' || s === 'overdue' ? html`
            <div class="cd-header">
              ${lbl ? html`<span class="cd-label">${f && f.overdue ? '⚠ ' + lbl : lbl}</span>` : ''}
              ${s === 'warning' ? html`<span class="cd-badge">WARNING</span>` : ''}
              ${s === 'overdue' ? html`<span class="cd-badge">OVERDUE</span>` : ''}
            </div>` : ''}
          ${f === null
            ? html`<div class="cd-empty-txt">No due date set</div>`
            : html`<div class="cd-digits">${this._renderDigits(f)}</div>`}
          ${f !== null && due ? html`
            <div class="cd-footer">
              <span>${due}${utc ? html`<span class="due-utc">${utc}</span>` : ''}</span>
            </div>` : ''}
        </div>
      </div>`;
  }

  /* ── MODE: split ── */
  _renderSplit() {
    const s  = this._status;
    const f  = this._smartFormat(this._remaining);
    const showDl = this._bool(this.showDeadline);
    const due = showDl ? this._formatDueDate() : '';
    const utc = showDl ? this._formatDueDateUTC() : '';
    const splitCls = { block: 'split-dblock', val: 'split-dval', unit: 'split-dunit', sep: 'split-colon' };
    const icon = s === 'ok' ? '✓' : s === 'warning' ? '⚠' : s === 'overdue' ? '✕' : '–';
    const accentLbl = s === 'ok' ? 'ON TRACK' : s === 'warning' ? 'WARNING' : s === 'overdue' ? 'OVERDUE' : this.label || 'SLA';
    return html`
      <div class="${s}" style="${this._outerStyle()}">
        <div class="split-root" style="${this._borderStyle()}">
          <div class="split-accent">
            <span class="split-icon">${icon}</span>
            <span class="split-status-lbl">${accentLbl}</span>
          </div>
          <div class="split-content">
            ${f === null
              ? html`<div class="split-empty">No due date set</div>`
              : html`<div class="split-digits">${this._renderDigits(f, splitCls)}</div>`}
            ${due ? html`
              <div class="split-due">Due: <strong>${due}</strong>
                ${utc ? html`<span class="due-utc">${utc}</span>` : ''}
              </div>` : ''}
          </div>
        </div>
      </div>`;
  }

  /* ── MODE: pill ── */
  _renderPill() {
    const s  = this._status;
    const f  = this._smartFormat(this._remaining);
    const lbl = this.label;
    const showDl = this._bool(this.showDeadline);
    const due = showDl ? this._formatDueDate() : '';
    const utc = showDl ? this._formatDueDateUTC() : '';
    const pillCls = { block: 'pill-dblock', val: 'pill-dval', unit: 'pill-dunit', sep: 'pill-colon' };
    return html`
      <div class="${s}" style="${this._outerStyle()}">
        <div class="pill-root">
          <div class="pill" style="${this._borderStyle()}">
            ${lbl ? html`<span class="pill-lbl">${lbl}</span><span class="pill-sep"></span>` : ''}
            ${f === null
              ? html`<span class="pill-msg">No due date</span>`
              : html`<div class="pill-cd">${this._renderDigits(f, pillCls)}</div>`}
            ${due ? html`<span class="pill-due">${due}${utc ? html` · <span style="color:#9ca3af">${utc}</span>` : ''}</span>` : ''}
          </div>
        </div>
      </div>`;
  }

  /* ── MODE: card ── */
  _renderCard() {
    const s  = this._status;
    const f  = this._smartFormat(this._remaining);
    const showDl = this._bool(this.showDeadline);
    const due = showDl ? this._formatDueDate() : '';
    const utc = showDl ? this._formatDueDateUTC() : '';
    const warnH = this.warningThreshold || 24;
    const lbl   = this.label;
    return html`
      <div class="${s}" style="${this._outerStyle()}">
        <div class="card-root" style="${this._borderStyle()}">
          ${lbl || s === 'warning' || s === 'overdue' ? html`
            <div class="card-hd">
              ${lbl ? html`<span class="card-hd-label">${f && f.overdue ? '⚠ ' + lbl : lbl}</span>` : ''}
              ${s === 'warning' ? html`<span class="card-badge">WARNING</span>` : ''}
              ${s === 'overdue' ? html`<span class="card-badge">OVERDUE</span>` : ''}
            </div>` : ''}
          <div class="card-body">
            ${due ? html`
              <div class="card-due">Due date
                <strong>${due}</strong>
                ${utc ? html`<span class="due-utc">${utc}</span>` : ''}
              </div>` : ''}
            ${f === null
              ? html`<div class="card-empty">No due date set</div>`
              : html`<div class="card-digits">${this._renderDigits(f)}</div>`}
            ${f && !f.overdue && s === 'warning' ? html`<div class="card-hint">Within ${warnH}h warning threshold</div>` : ''}
            ${f && !f.overdue && s === 'ok'      ? html`<div class="card-hint">Warning at &lt;${warnH}h before deadline</div>` : ''}
          </div>
        </div>
      </div>`;
  }

  render() {
    const mode = (this.displayMode || 'countdown').toLowerCase();
    if (mode === 'split') return this._renderSplit();
    if (mode === 'pill')  return this._renderPill();
    if (mode === 'card')  return this._renderCard();
    return this._renderCountdown();
  }
}

customElements.define('plugin-nwsla', NWSla);

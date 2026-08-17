import { LitElement, html, css } from 'https://cdn.jsdelivr.net/gh/lit/dist@2/all/lit-all.min.js';

/**
 * NW Progress Bar - Nintex Plugin
 * Displays a multi-step progress tracker.
 *
 */
class NWProgressBar extends LitElement {

  static getMetaConfig() {
    return {
      controlName: 'Progress Bar',
      fallbackDisableSubmit: false,
      description: 'Multi-step progress tracker',
      iconUrl: 'https://ciliace.github.io/cdnntx/images/icons/icon-nwprogressbar.svg',
      groupName: 'Visual',
      version: '1.0',
      properties: {
        stepsJSON: {
          type: 'string',
          title: 'Steps JSON',
          description: 'JSON array: [{ "label": "Submit", "description": "...", "status": "pending | active | completed | error" }, ...]',
          maxLength: 10000
        },
        layout: {
          type: 'string',
          title: 'Layout',
          enum: ['bubbles bar', 'bubbles', 'segmented', 'cards'],
          description: ' ',
          defaultValue: 'bubbles'
        },
        showDescriptions: {
          type: 'boolean',
          title: 'Show step descriptions',
          description: 'Show description text below each step label',
          defaultValue: true
        },
        labelAlign: {
          type: 'string',
          title: 'Label alignment',
          enum: ['left', 'center', 'right'],
          description: 'Text alignment for step labels',
          defaultValue: 'center'
        }
      },
      standardProperties: {
        description: true,
        readOnly: true,
        visibility: true
      }
    };
  }

  static get properties() {
    return {
      stepsJSON:        { type: String },
      layout:           { type: String },
      showDescriptions: { type: Boolean },
      labelAlign:       { type: String },
      _draftSteps:      { state: true },
      _copied:          { state: true }
    };
  }

  constructor() {
    super();
    this.stepsJSON        = '';
    this.layout           = 'bubbles';
    this.showDescriptions = true;
    this.labelAlign       = 'center';
    this._copied          = false;
    this._draftSteps      = [
      { label: 'Step 1', description: '', status: 'active'  },
      { label: 'Step 2', description: '', status: 'pending' }
    ];
  }

  /* Styles */
  static get styles() {
    return css`
      :host {
        display: block;
        font-family: var(--ntx-form-theme-font-family, system-ui, sans-serif);
        --accent: var(--ntx-form-theme-color-primary, #0057ff);
        --radius: 999px;
        --track-h: 3px;
        --step-size: 36px;
        box-sizing: border-box;
      }
      .wrapper { width: 100%; padding: 8px 0; overflow-x: auto; }

      /* Shared bubbles layout */
      .steps-h { display: flex; align-items: flex-start; width: 100%; min-width: 200px; }
      .step-h { flex: 1; display: flex; flex-direction: column; align-items: center; position: relative; }
      .step-h:not(:last-child)::after {
        content: ''; position: absolute;
        top: calc(var(--step-size) / 2);
        left: calc(50% + var(--step-size) / 2);
        right: calc(-50% + var(--step-size) / 2);
        height: var(--track-h); background: #e0e0e0; transition: background 0.4s;
      }
      .step-h.completed:not(:last-child)::after,
      .step-h.active:not(:last-child)::after { background: var(--accent); }

      .bubble {
        width: var(--step-size); height: var(--step-size); border-radius: var(--radius);
        display: flex; align-items: center; justify-content: center;
        font-weight: 700; font-size: 14px; flex-shrink: 0;
        border: 2.5px solid #e0e0e0; background: #fff; color: #aaa;
        transition: background 0.35s, border-color 0.35s, color 0.35s, box-shadow 0.35s;
        position: relative; z-index: 1;
      }
      .bubble svg { width: 16px; height: 16px; stroke: currentColor; fill: none; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; flex-shrink: 0; }
      .pending   .bubble { border-color: #d0d0d0; color: #bbb; background: #fafafa; }
      .active    .bubble { border-color: var(--accent); background: var(--accent); color: #fff; box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 20%, transparent); }
      .completed .bubble { border-color: var(--accent); background: var(--accent); color: #fff; }
      .error     .bubble { border-color: #e53e3e; background: #e53e3e; color: #fff; }

      .label-area-h { display: flex; flex-direction: column; align-items: center; margin-top: 10px; text-align: center; padding: 0 4px; }
      .step-label { font-size: 13px; font-weight: 600; color: #333; line-height: 1.3; }
      .active    .step-label { color: var(--accent); }
      .completed .step-label { color: var(--accent); }
      .error     .step-label { color: #e53e3e; }
      .pending   .step-label { color: #999; }
      .step-desc { font-size: 11.5px; color: #aaa; margin-top: 3px; line-height: 1.4; }
      .completed .step-desc, .active .step-desc { color: #666; }

      /* Progress bar */
      .progress-bar { margin-top: 10px; }
      .bar-track { width: 100%; height: 6px; background: #e8e8e8; border-radius: 999px; overflow: hidden; }
      .bar-fill  { height: 100%; background: var(--accent); border-radius: 999px; transition: width 0.5s cubic-bezier(.4,0,.2,1); }

      /* Layout - Segmented bar */
      .seg-bar { display: flex; gap: 3px; width: 100%; height: 10px; }
      .seg { flex: 1; transition: background 0.3s; }
      .seg:first-child { border-radius: 999px 0 0 999px; }
      .seg:last-child  { border-radius: 0 999px 999px 0; }
      .seg:first-child:last-child { border-radius: 999px; }
      .seg.done    { background: var(--accent); }
      .seg.pending { background: #e5e7eb; }

      .seg-legend { display: flex; gap: 0; width: 100%; margin-top: 10px; }
      .seg-legend-item { flex: 1; display: flex; align-items: center; gap: 5px; }
      .seg-legend-item.align-left   { justify-content: flex-start; }
      .seg-legend-item.align-center { justify-content: center; }
      .seg-legend-item.align-right  { justify-content: flex-end; }
      .seg-lbl { font-size: 11px; }
      .seg-lbl.done    { color: var(--accent); font-weight: 500; }
      .seg-lbl.pending { color: #9ca3af; }



      /* Designer hint */
      .designer-hint {
        border: 1.5px dashed color-mix(in srgb, var(--accent) 40%, transparent);
        border-radius: 10px;
        background: color-mix(in srgb, var(--accent) 5%, #fff);
        font-family: var(--ntx-form-theme-font-family, sans-serif);
        overflow: hidden;
      }
      .dh-header {
        display: flex; align-items: center; gap: 10px;
        padding: 10px 14px;
        background: color-mix(in srgb, var(--accent) 12%, #fff);
        border-bottom: 1px solid color-mix(in srgb, var(--accent) 25%, transparent);
      }
      .dh-header-icon {
        width: 30px; height: 30px; border-radius: 50%;
        background: var(--accent);
        display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      }
      .dh-header-icon svg { width: 15px; height: 15px; stroke: white; fill: none; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
      .dh-header-text { flex: 1; }
      .dh-header-title { font-size: 12px; font-weight: 700; color: color-mix(in srgb, var(--accent) 80%, #000); margin: 0; }
      .dh-header-sub   { font-size: 10.5px; color: color-mix(in srgb, var(--accent) 70%, #000); margin: 0; }
      .dh-body { padding: 10px 14px; display: flex; flex-direction: column; gap: 6px; }
      .dh-step-row {
        display: flex; align-items: center; gap: 6px;
        background: white;
        border: 1px solid color-mix(in srgb, var(--accent) 20%, #e5e7eb);
        border-radius: 7px; padding: 6px 8px;
      }
      .dh-step-num {
        width: 22px; height: 22px; border-radius: 50%;
        background: var(--accent); color: white;
        font-size: 11px; font-weight: 700;
        display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      }
      .dh-step-label, .dh-step-desc {
        flex: 2; font-size: 12px;
        border: 1px solid #e5e7eb; border-radius: 5px;
        padding: 4px 7px; color: #374151;
        background: #f9fafb; outline: none;
        font-family: inherit; min-width: 0;
      }
      .dh-step-label:focus, .dh-step-desc:focus { border-color: var(--accent); background: white; }
      .dh-step-status {
        flex: 1; font-size: 11.5px;
        border: 1px solid #e5e7eb; border-radius: 5px;
        padding: 4px 5px; color: #374151;
        background: #f9fafb; outline: none;
        font-family: inherit; cursor: pointer; min-width: 0;
      }
      .dh-step-status:focus { border-color: var(--accent); }
      .dh-remove-btn {
        background: none; border: none; cursor: pointer;
        color: #d1d5db; padding: 2px; line-height: 1;
        flex-shrink: 0; border-radius: 4px;
        transition: color 0.15s, background 0.15s;
      }
      .dh-remove-btn:hover { color: #ef4444; background: #fee2e2; }
      .dh-remove-btn svg { width: 14px; height: 14px; stroke: currentColor; fill: none; stroke-width: 2.2; stroke-linecap: round; }
      .dh-footer { display: flex; align-items: center; gap: 8px; padding: 8px 14px 12px; flex-wrap: wrap; }
      .dh-add-btn {
        display: inline-flex; align-items: center; gap: 5px;
        font-size: 11.5px; font-weight: 600;
        color: var(--accent);
        background: color-mix(in srgb, var(--accent) 10%, #fff);
        border: 1px solid color-mix(in srgb, var(--accent) 30%, transparent);
        border-radius: 6px; padding: 5px 10px;
        cursor: pointer; font-family: inherit; transition: background 0.15s;
      }
      .dh-add-btn:hover { background: color-mix(in srgb, var(--accent) 18%, #fff); }
      .dh-add-btn svg { width: 13px; height: 13px; stroke: currentColor; fill: none; stroke-width: 2.5; stroke-linecap: round; }
      .dh-copy-btn {
        display: inline-flex; align-items: center; gap: 5px;
        font-size: 11.5px; font-weight: 600;
        color: white; background: var(--accent);
        border: 1px solid var(--accent);
        border-radius: 6px; padding: 5px 12px;
        cursor: pointer; font-family: inherit; transition: background 0.15s;
        margin-left: auto;
      }
      .dh-copy-btn:hover { background: color-mix(in srgb, var(--accent) 85%, #000); }
      .dh-copy-btn.copied { background: #16a34a; border-color: #16a34a; }
      .dh-copy-btn svg { width: 13px; height: 13px; stroke: currentColor; fill: none; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
      .dh-step-instruction { display: flex; align-items: center; gap: 5px; font-size: 10.5px; color: color-mix(in srgb, var(--accent) 70%, #000); margin-top: 3px; }
      .dh-col-headers {
        display: flex; gap: 6px; padding: 0 14px 2px;
        font-size: 10px; font-weight: 600;
        color: color-mix(in srgb, var(--accent) 50%, #9ca3af);
        text-transform: uppercase; letter-spacing: .04em;
      }
      .dh-col-num    { width: 22px; flex-shrink: 0; }
      .dh-col-label  { flex: 2; min-width: 0; padding-left: 2px; }
      .dh-col-desc   { flex: 2; min-width: 0; padding-left: 2px; }
      .dh-col-status { flex: 1; min-width: 0; padding-left: 2px; }
      .dh-col-del    { width: 20px; flex-shrink: 0; }
    `;
  }

  /* Parse steps */
  _parseSteps() {
    if (!this.stepsJSON) return null;
    let raw = String(this.stepsJSON).trim();
    if (!raw) return null;
    try {
      let parsed = JSON.parse(raw);
      if (typeof parsed === 'string') parsed = JSON.parse(parsed);
      if (Array.isArray(parsed) && parsed.length) return parsed;
      return null;
    } catch (_) { return null; }
  }

  /* Icon helpers */
  _checkIcon() {
    return html`<svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>`;
  }
  _errorIcon() {
    return html`<svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
  }
  _spinnerIcon() {
    return html`
      <svg viewBox="0 0 24 24" style="animation:spin 1s linear infinite">
        <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2.5" fill="none" stroke-dasharray="28" stroke-dashoffset="10" stroke-linecap="round"/>
      </svg>
      <style>@keyframes spin{to{transform:rotate(360deg)}}</style>`;
  }
  _bubbleContent(step, index) {
    const s = (step.status || 'pending').toLowerCase();
    if (s === 'completed') return this._checkIcon();
    if (s === 'error')     return this._errorIcon();
    if (s === 'active')    return this._spinnerIcon();
    return html`<span>${index + 1}</span>`;
  }

  /* Designer builder */
  _addStep() {
    this._draftSteps = [...this._draftSteps, { label: `Step ${this._draftSteps.length + 1}`, description: '', status: 'pending' }];
  }
  _removeStep(i) {
    this._draftSteps = this._draftSteps.filter((_, idx) => idx !== i);
  }
  _updateStep(i, field, value) {
    this._draftSteps = this._draftSteps.map((s, idx) => idx === i ? { ...s, [field]: value } : s);
  }
  _buildJSON() {
    return JSON.stringify(
      this._draftSteps.map(s => ({ label: s.label || '', description: s.description || '', status: s.status || 'pending' })),
      null, 2
    );
  }
  async _copyJSON() {
    try {
      await navigator.clipboard.writeText(this._buildJSON());
    } catch {
      const ta = document.createElement('textarea');
      ta.value = this._buildJSON();
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    this._copied = true;
    setTimeout(() => { this._copied = false; }, 2000);
  }

  /* Designer hint */
  _renderDesignerHint() {
    return html`
      <div class="designer-hint">
        <div class="dh-header">
          <div class="dh-header-icon">
            <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="9" x2="15" y2="9"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="12" y2="17"/></svg>
          </div>
          <div class="dh-header-text">
            <p class="dh-header-title">NW Progress Bar - Step Builder</p>
            <p class="dh-header-sub">
              <span class="dh-step-instruction">Switch to <strong>Preview</strong> → Fill in the steps and click <strong>Copy JSON</strong> → Switch back to <strong>Designer</strong>, paste into <strong>Steps JSON</strong></span>
            </p>
          </div>
        </div>
        <div class="dh-col-headers" style="margin-top:8px">
          <span class="dh-col-num">#</span>
          <span class="dh-col-label">Label</span>
          <span class="dh-col-desc">Description</span>
          <span class="dh-col-status">Status</span>
          <span class="dh-col-del"></span>
        </div>
        <div class="dh-body">
          ${this._draftSteps.map((step, i) => html`
            <div class="dh-step-row">
              <div class="dh-step-num">${i + 1}</div>
              <input class="dh-step-label" type="text" placeholder="Label"
                .value="${step.label}"
                @input="${e => this._updateStep(i, 'label', e.target.value)}"/>
              <input class="dh-step-desc" type="text" placeholder="Description (optional)"
                .value="${step.description}"
                @input="${e => this._updateStep(i, 'description', e.target.value)}"/>
              <select class="dh-step-status"
                .value="${step.status}"
                @change="${e => this._updateStep(i, 'status', e.target.value)}">
                <option value="pending"   ?selected="${step.status === 'pending'}">Pending</option>
                <option value="active"    ?selected="${step.status === 'active'}">Active</option>
                <option value="completed" ?selected="${step.status === 'completed'}">Completed</option>
                <option value="error"     ?selected="${step.status === 'error'}">Error</option>
              </select>
              <button class="dh-remove-btn" @click="${() => this._removeStep(i)}">
                <svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
          `)}
        </div>
        <div class="dh-footer">
          <button class="dh-add-btn" @click="${this._addStep}">
            <svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            Add step
          </button>
          <button class="dh-copy-btn ${this._copied ? 'copied' : ''}" @click="${this._copyJSON}">
            ${this._copied
              ? html`<svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg> Copied!`
              : html`<svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg> Copy JSON`
            }
          </button>
        </div>
      </div>`;
  }

  /* Layout renderers */
  _renderBubbles(steps, showBar) {
    const total     = steps.length;
    const completed = steps.filter(s => s.status?.toLowerCase() === 'completed').length;
    const pct       = Math.round((completed / total) * 100);
    const showDesc  = this.showDescriptions === true || this.showDescriptions === 'true' || this.showDescriptions === '';

    return html`
      <div class="wrapper">
        <div class="steps-h">
          ${steps.map((step, i) => {
            const status = (step.status || 'pending').toLowerCase();
            const label  = step.label || `Step ${i + 1}`;
            const desc   = (step.description || '').trim();
            return html`
              <div class="step-h ${status}">
                <div class="bubble">${this._bubbleContent(step, i)}</div>
                <div class="label-area-h">
                  <span class="step-label">${label}</span>
                  ${showDesc && desc ? html`<span class="step-desc">${desc}</span>` : ''}
                </div>
              </div>`;
          })}
        </div>
        ${showBar ? html`
          <div class="progress-bar">
            <div class="bar-track">
              <div class="bar-fill" style="width:${pct}%"></div>
            </div>
          </div>` : ''}
      </div>`;
  }

  _renderD(steps) {
    const align = this.labelAlign || 'center';
    return html`
      <div class="wrapper">
        <div class="seg-bar">
          ${steps.map(step => {
            const done = ['completed', 'active'].includes((step.status || '').toLowerCase());
            return html`<div class="seg ${done ? 'done' : 'pending'}"></div>`;
          })}
        </div>
        <div class="seg-legend">
          ${steps.map(step => {
            const done = ['completed', 'active'].includes((step.status || '').toLowerCase());
            return html`
              <div class="seg-legend-item align-${align}">
                <span class="seg-lbl ${done ? 'done' : 'pending'}">${step.label || ''}</span>
              </div>`;
          })}
        </div>
      </div>`;
  }

  _renderE(steps) {
    const total     = steps.length;
    const completed = steps.filter(s => s.status?.toLowerCase() === 'completed').length;
    const pct       = Math.round((completed / total) * 100);

    const cardIcon = (status) => {
      if (status === 'completed') return html`<svg viewBox="0 0 24 24" style="width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round"><polyline points="20 6 9 17 4 12"/></svg>`;
      if (status === 'active')    return html`
        <svg viewBox="0 0 24 24" style="width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:2.5;stroke-linecap:round;animation:spin 1s linear infinite">
          <circle cx="12" cy="12" r="9" stroke-dasharray="28" stroke-dashoffset="10" stroke-linecap="round"/>
        </svg>
        <style>@keyframes spin{to{transform:rotate(360deg)}}</style>`;
      if (status === 'error')     return html`<svg viewBox="0 0 24 24" style="width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:2.5;stroke-linecap:round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
      /* pending - clock */
      return html`<svg viewBox="0 0 24 24" style="width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
    };

    return html`
      <div class="wrapper">
        <div style="display:flex;flex-wrap:wrap;gap:8px;width:100%;margin-bottom:14px">
          ${steps.map(step => {
            const status      = (step.status || 'pending').toLowerCase();
            const isActive    = status === 'active';
            const isCompleted = status === 'completed';
            const isError     = status === 'error';
            const cardStyle   = isActive
              ? 'background:color-mix(in srgb,var(--accent) 8%,#fff);border:2px solid var(--accent);color:var(--accent)'
              : isCompleted
              ? 'background:color-mix(in srgb,var(--accent) 8%,#fff);border:1px solid color-mix(in srgb,var(--accent) 40%,transparent);color:var(--accent)'
              : isError
              ? 'background:#fef2f2;border:1px solid #fca5a5;color:#e53e3e'
              : 'background:#f9fafb;border:1px solid #e5e7eb;color:#9ca3af';

            return html`
              <div style="flex:1 1 100px;box-sizing:border-box;border-radius:8px;padding:10px 12px;text-align:center;${cardStyle}">
                <div style="display:flex;justify-content:center;margin-bottom:6px">${cardIcon(status)}</div>
                <div style="font-size:12px;font-weight:500;line-height:1.3">${step.label || ''}</div>
              </div>`;
          })}
        </div>
        <div class="bar-track">
          <div class="bar-fill" style="width:${pct}%"></div>
        </div>
      </div>`;
  }

  /* Main render */
  render() {
    const steps = this._parseSteps();
    if (!steps) return this._renderDesignerHint();

    const layout = (this.layout || 'bubbles').toLowerCase();
    if (layout === 'bubbles bar') return this._renderBubbles(steps, true);
    if (layout === 'segmented')   return this._renderD(steps);
    if (layout === 'cards')       return this._renderE(steps);
    return this._renderBubbles(steps, false); /* bubbles - default */
  }
}

customElements.define('plugin-nwprogressbar', NWProgressBar);
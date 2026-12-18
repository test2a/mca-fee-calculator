/* =============================================================================
   MCA Fee & Penalty Calculator — UI layer
   State in one object, rendered from scratch on every change. No framework.
   ============================================================================= */
(() => {
  'use strict';

  const E = window.MCA_ENGINE;
  const D = window.DATA;
  const STORE_KEY = 'mca-fee-calculator/v1';

  /* ------------------------------------------------------------------ state */
  const state = {
    structure: 'private',
    capital: 1000000,
    filingDate: E.mk(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()),
    assessmentYear: 2024,
    agm: null,
    incorporation: null,
    manualDue: {},
    kycStartYear: 2025,
    dmCount: 2,
    kycPeople: '',
    rows: [],
    openRows: {},
    agendaFrom: null,
    search: '',
    theme: 'light',
    incFiled: null,       // null = not asked; true = incorporation filings done; false = not done
    annualFiled: null,    // null = not asked; true = annual filings done; false = not done
    ledgerMode: null,     // null = manual; 'full' | 'annualBacklog' | 'review' = auto-generated
  };

  const DEFAULT_ROWS = [
    { id: 'r-aoc4', formId: 'aoc4', qty: 1 },
    { id: 'r-mgt7', formId: 'mgt7', qty: 1 },
    { id: 'r-adt1', formId: 'adt1', qty: 1 },
  ];

  /* ---------------------------------------------------------------- helpers */
  const $ = (id) => document.getElementById(id);
  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') n.className = v;
        else if (k === 'html') n.innerHTML = v;
        else if (k === 'text') n.textContent = v;
        else if (k === 'dataset') Object.assign(n.dataset, v);
        else n.setAttribute(k, v);
      }
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return n;
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const svg = (path, w = 16) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  const ICON = {
    warn: svg('<path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>', 14),
    check: svg('<path d="M20 6 9 17l-5-5"/>', 14),
    trash: svg('<path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14"/>', 14),
    plus: svg('<path d="M12 5v14M5 12h14"/>', 16),
    chev: svg('<path d="m6 9 6 6 6-6"/>', 14),
  };

  const numFmt = new Intl.NumberFormat('en-IN');
  function parseAmount(str) {
    const n = Number(String(str).replace(/[^0-9.]/g, ''));
    return isNaN(n) ? 0 : n;
  }
  function fmtInput(n) { return numFmt.format(Math.round(n)); }
  function isoToDate(iso) { return E.parseISO(iso); }
  function dateToIso(d) { return d ? E.toISO(d) : ''; }

  function persist() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        structure: state.structure, capital: state.capital,
        filingDate: dateToIso(state.filingDate), assessmentYear: state.assessmentYear,
        agm: dateToIso(state.agm), incorporation: dateToIso(state.incorporation),
        manualDue: state.manualDue, kycStartYear: state.kycStartYear,
        dmCount: state.dmCount, kycPeople: state.kycPeople, rows: state.rows, theme: state.theme,
        incFiled: state.incFiled, annualFiled: state.annualFiled, ledgerMode: state.ledgerMode,
      }));
    } catch (_) { /* storage full or blocked — the page still works */ }
  }
  function restore() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return false;
      const s = JSON.parse(raw);
      Object.assign(state, {
        structure: s.structure || 'private',
        capital: Number(s.capital) || 0,
        filingDate: isoToDate(s.filingDate) || state.filingDate,
        assessmentYear: Number(s.assessmentYear) || state.assessmentYear,
        agm: isoToDate(s.agm),
        incorporation: isoToDate(s.incorporation),
        manualDue: s.manualDue || {},
        kycStartYear: Number(s.kycStartYear) || state.kycStartYear,
        dmCount: Number(s.dmCount) || 0,
        kycPeople: s.kycPeople || '',
        rows: Array.isArray(s.rows) ? s.rows : DEFAULT_ROWS,
        theme: s.theme === 'dark' ? 'dark' : 'light',
        incFiled: (s.incFiled === true || s.incFiled === false) ? s.incFiled : null,
        annualFiled: (s.annualFiled === true || s.annualFiled === false) ? s.annualFiled : null,
        ledgerMode: (s.ledgerMode === 'full' || s.ledgerMode === 'annualBacklog' || s.ledgerMode === 'review') ? s.ledgerMode : null,
      });
      return true;
    } catch (_) { return false; }
  }

  /* ------------------------------------------------------------ the context */
  function buildCtx(filingOverride) {
    const isLlp = state.structure === 'llp';
    return {
      capital: state.structure === 'nocapital' ? 0 : state.capital,
      structure: state.structure,
      assessmentYear: state.assessmentYear,
      firstFy: incFYOf(state.incorporation),
      agm: isLlp ? null : state.agm,
      agmMode: 'holding',
      incorporation: state.incorporation,
      eventDate: null,
      auditorMeeting: null,
      halfYear: 'mar',
      kycStartYear: state.kycStartYear,
      calendarYear: state.assessmentYear + 1,
      filingDate: filingOverride || state.filingDate,
    };
  }

  function computeRows(filingOverride) {
    return state.rows.map((row) => {
      const form = D.FORMS.find((f) => f.id === row.formId);
      if (!form) return null;
      const ctx = buildCtx(filingOverride);
      // A backlog row carries its own financial year: resolve its due dates against
      // that year, with the statutory AGM (30 September) of the following year.
      if (row.fy && row.fy !== state.assessmentYear) {
        ctx.assessmentYear = row.fy;
        ctx.agm = null;
        ctx.calendarYear = row.fy + 1;
      }
      if (row.eventDate) ctx.eventDate = E.parseISO(row.eventDate);
      if (form.due.base === 'auditor_appointment') ctx.auditorMeeting = ctx.eventDate || state.agm;
      if (form.due.base === 'event' && form.id === 'adt1' && !ctx.eventDate) ctx.auditorMeeting = state.agm;
      if (form.halfyearBases) ctx.halfYear = row.halfYear || 'mar';
      // DIR-3 KYC — one row covers every director needing KYC
      if (form.id === 'dir3kyc') row = Object.assign({}, row, { qty: Math.max(1, state.dmCount || 1) });
      if (form.id === 'dir3kyc') {
        ctx.kycStartYear = state.kycStartYear;
      }
      ctx.manualDue = state.manualDue[row.id] ? E.parseISO(state.manualDue[row.id]) : null;
      return E.computeForm(form, row, ctx);
    }).filter(Boolean);
  }

  /* =====================================================================
     RENDER — inputs
     ===================================================================== */
  function renderYearSelect() {
    const sel = $('assessment-year');
    sel.innerHTML = '';
    const now = new Date();
    const latest = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    for (let y = latest; y >= latest - 9; y--) {
      const o = el('option', { value: y });
      o.textContent = `FY ${y}-${String(y + 1).slice(2)}`;
      sel.append(o);
    }
    sel.value = String(state.assessmentYear);
  }

  function renderKycCycleSelect() {
    const sel = $('kyc-cycle');
    sel.innerHTML = '';
    const now = new Date();
    const latest = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    for (let y = latest; y >= latest - 9; y--) {
      const o = el('option', { value: y });
      const third = y + 2;
      o.textContent = `FY ${y}-${String(y + 1).slice(2)} → FY ${third}-${String(third + 1).slice(2)} (due 30 Jun ${third + 1})`;
      sel.append(o);
    }
    sel.value = String(state.kycStartYear);
  }

  function syncInputs() {
    document.querySelectorAll('.seg').forEach((seg) => {
      const f = seg.dataset.field;
      if (f === 'compInc' || f === 'compAnnual') {
        const v = f === 'compInc'
          ? (state.incFiled === null ? 'no' : (state.incFiled ? 'yes' : 'no'))
          : (state.annualFiled === null ? 'no' : (state.annualFiled ? 'yes' : 'no'));
        seg.querySelectorAll('[role="radio"]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.value === v)));
        return;
      }
      seg.querySelectorAll('[role="radio"]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.value === state[f])));
    });
    const llp = state.structure === 'llp';
    $('agm-field').hidden = llp;
    document.querySelectorAll('[data-preset="kyc"], [data-preset="adjudication"]').forEach((b) => { b.hidden = llp; });
    $('capital-label').textContent = llp ? 'Total contribution of partners' : 'Nominal (authorised) share capital';
    $('capital').value = fmtInput(state.capital);
    $('filing-date').value = dateToIso(state.filingDate);
    $('agm-date').value = dateToIso(state.agm);
    $('incorporation-date').value = dateToIso(state.incorporation);
    $('dm-count').value = state.dmCount;
    $('kyc-people').value = state.kycPeople;
    $('assessment-year').value = String(state.assessmentYear);
    $('kyc-cycle').value = String(state.kycStartYear);

    const cap = state.structure === 'nocapital' ? 0 : state.capital;
    if (llp) {
      $('capital-slab').textContent = E.llpSlabLabel(cap);
      $('capital-fee').textContent = E.inr(E.llpNormalFee(cap));
    } else {
      $('capital-slab').textContent = state.structure === 'nocapital' ? 'no share capital (flat fee)' : E.normalFeeSlabLabel(cap);
      $('capital-fee').textContent = state.structure === 'nocapital' ? '₹200' : E.inr(E.normalFee(cap));
    }
    $('capital').disabled = state.structure === 'nocapital';
    $('structure-hint').textContent = state.structure === 'llp'
      ? 'LLP: the fee runs on the partners\' total contribution (Annexure A: ₹50 to ₹600 per document); a late filing is a multiple of that normal fee by delay and LLP size.'
      : state.structure === 'opc'
      ? 'OPC: the same Table A slabs apply, and no AGM is required — use the AGM basis in each row if your form is AGM-driven.'
      : state.structure === 'small'
        ? 'Small company: same Table A slabs; MGT-7A replaces MGT-7 for the annual return.'
        : state.structure === 'nocapital'
          ? 'Company without share capital: the flat ₹200 fee under item 6 applies to every filing.'
          : 'Table A applies the same slabs to private and public companies; only the nominal capital matters.';
  }

  /* =====================================================================
     RENDER — ledger
     ===================================================================== */
  function badgeFor(r) {
    if (r.status === 'late' && r.waived > 0 && r.additional === 0) return `<span class="badge badge-info">Waived · ${r.delayDays} d</span>`;
    if (r.blocked) return `<span class="badge badge-danger">Blocked · ${r.delayDays} d</span>`;
    switch (r.status) {
      case 'late': return `<span class="badge badge-danger">Overdue · ${r.delayDays} d</span>`;
      case 'due': return '<span class="badge badge-warn">Due today</span>';
      case 'ok':
        if (r.form.id === 'dir3kyc' && r.delayDays > 0) return `<span class="badge badge-warn">Late window</span>`;
        if (r.form.id === 'dir3kyc') return '<span class="badge badge-ok">Within window</span>';
        return '<span class="badge badge-ok">On time</span>';
      case 'noduedate': return '<span class="badge badge-neutral">Enter due date</span>';
      case 'nodate': return '<span class="badge badge-neutral">Set filing date</span>';
      default: return '';
    }
  }

  function renderLedger(results) {
    const list = $('ledger-list');
    list.innerHTML = '';

    if (!state.rows.length) {
      list.append(el('li', { class: 'ledger-empty', html: '<strong>No forms in the ledger yet</strong>Search above or load a preset to begin.' }));
      $('form-count').textContent = '0 forms';
      return;
    }

    $('form-count').textContent = `${state.rows.length} form${state.rows.length === 1 ? '' : 's'}`;

    state.rows.forEach((row, idx) => {
      const r = results[idx];
      if (!r) return;
      const open = !!state.openRows[row.id];
      const form = r.form;
      const late = r.status === 'late';

      const wrap = el('li', { class: `form-row${late ? ' is-late' : ''}${open ? ' is-open' : ''}` });

      /* ---- summary ---- */
      const nameWrap = el('div', { class: 'row-name' });
      nameWrap.append(el('strong', { text: row.label || form.name }));
      nameWrap.insertAdjacentHTML('beforeend', badgeFor(r));
      if (row.fy) nameWrap.append(el('span', { class: 'badge badge-neutral fy-chip', text: fyLabel(row.fy) }));

      const money = el('div', { class: 'row-money' });
      const waived = r.status === 'late' && r.waived > 0 && r.additional === 0;
      money.append(el('span', { class: `row-total${late && !waived ? ' has-late' : ''}`, text: E.inr(r.total) }));
      money.append(el('span', {
        class: `row-delay${late && !waived ? ' late' : ''}`,
        text: late
          ? (waived ? `Due ${E.fmtDate(r.dueDate)} · ${r.delayDays} days late · waived` : `Due ${E.fmtDate(r.dueDate)} · ${r.delayDays} days late`)
          : r.dueDate ? `Due ${E.fmtDate(r.dueDate)}`
            : r.dueLabel,
      }));

      const main = el('div', { class: 'row-main' });
      const idBox = el('div', { class: 'row-id' });
      idBox.append(nameWrap);
      if (r.status !== 'noduedate') {
        idBox.append(el('span', { class: 'row-title', text: form.title }));
      } else {
        idBox.append(el('span', { class: 'row-title', text: r.dueLabel }));
      }
      main.append(idBox, money);

      const mainBtn = el('button', {
        type: 'button', class: 'row-toggle sr-only',
      });
      main.append(mainBtn);

      wrap.append(main);

      /* ---- detail ---- */
      const detail = el('div', { class: 'row-detail' });
      detail.hidden = !open;

      if (open) {
        const grid = el('div', { class: 'detail-grid' });
        const addItem = (dt, dd, ddClass) => {
          const box = el('div', { class: 'detail-item' });
          box.append(el('dt', { text: dt }));
          box.append(el('dd', { class: ddClass || '', text: dd }));
          grid.append(box);
        };
        addItem('Due date', r.dueDate ? E.fmtDate(r.dueDate) : '—');
        addItem('Delay', late ? `${r.delayDays} days` : r.status === 'ok' ? 'None' : '—');
        addItem('Rule', form.rule);
        addItem('Fee basis', D.CATEGORIES[form.cat] || '—');
        detail.append(grid);

        if (r.halfYearSpan) {
          const hy = el('p', { class: 'hint', text: `Half-year covered: ${r.halfYearSpan}` });
          detail.append(hy);
        }

        const lines = el('div', { class: 'calc-lines' });
        r.detail.forEach((d) => {
          const ln = el('div', { class: 'calc-line' });
          ln.append(el('span', { text: d.k }), el('span', { text: d.v }));
          lines.append(ln);
        });
        if (r.qty > 1) {
          const q = el('div', { class: 'calc-line' });
          q.append(el('span', { text: `Quantity` }), el('span', { text: `${r.qty}` }));
          lines.append(q);
        }
        const tot = el('div', { class: 'calc-line total' });
        tot.append(el('span', { text: 'Challan payable' }), el('span', { text: E.inr(r.total) }));
        lines.append(tot);
        detail.append(lines);

        (r.warnings || []).forEach((w) => {
          detail.append(el('div', { class: 'row-warn', html: `${ICON.warn}<span>${esc(w)}</span>` }));
        });
        if (form.note && open) detail.append(el('p', { class: 'hint', text: form.note }));

        /* ---- controls ---- */
        const controls = el('div', { class: 'row-controls' });

        if (form.branches) {
          form.branches.forEach((br) => {
            const f = el('label', { class: 'field' });
            f.append(el('span', { class: 'label', text: br.label }));
            const sel = el('select', { dataset: { row: row.id, branch: br.id }, 'aria-label': `${form.name}: ${br.label}` });
            br.options.forEach((o) => {
              const opt = el('option', { value: o.id, text: o.label });
              if ((row.branch && row.branch[br.id]) === o.id) opt.selected = true;
              sel.append(opt);
            });
            f.append(sel);
            controls.append(f);
          });
        }

        if (form.amountLabel) {
          const f = el('label', { class: 'field' });
          f.append(el('span', { class: 'label', text: form.amountLabel }));
          f.append(el('input', {
            type: 'text', inputmode: 'numeric', dataset: { row: row.id, field: 'amount' },
            value: row.amount ? fmtInput(row.amount) : '', placeholder: 'e.g. 50,00,000',
            'aria-label': `${form.name}: ${form.amountLabel}`,
          }));
          controls.append(f);
        }

        if (form.due.base === 'event' || form.due.base === 'auditor_appointment') {
          const f = el('label', { class: 'field' });
          f.append(el('span', { class: 'label', text: form.due.base === 'auditor_appointment' ? 'Date of the appointing meeting' : 'Date of the event / resolution' }));
          f.append(el('input', {
            type: 'date', dataset: { row: row.id, field: 'eventDate' },
            value: row.eventDate || '', 'aria-label': `${form.name}: event date`,
          }));
          controls.append(f);
        }

        if (form.halfyearBases) {
          const f = el('label', { class: 'field' });
          f.append(el('span', { class: 'label', text: 'Half-year' }));
          const sel = el('select', { dataset: { row: row.id, field: 'halfYear' }, 'aria-label': `${form.name}: half-year` });
          [['mar', '1 Oct – 31 Mar'], ['sep', '1 Apr – 30 Sep']].forEach(([v, t]) => {
            const o = el('option', { value: v, text: t });
            if ((row.halfYear || 'mar') === v) o.selected = true;
            sel.append(o);
          });
          f.append(sel);
          controls.append(f);
        }

        if (form.due.base === 'manual') {
          const f = el('label', { class: 'field' });
          f.append(el('span', { class: 'label', text: 'Due date (optional)' }));
          f.append(el('input', {
            type: 'date', dataset: { row: row.id, field: 'manualDue' },
            value: state.manualDue[row.id] || '', 'aria-label': `${form.name}: due date`,
          }));
          controls.append(f);
        }

        // Quantity (except DIR-3 KYC, which counts directors)
        if (form.id !== 'dir3kyc') {
          const f = el('label', { class: 'field' });
          f.append(el('span', { class: 'label', text: form.qtyLabel || 'Filings' }));
          f.append(el('input', {
            type: 'number', min: '1', max: '50', value: String(row.qty || 1),
            dataset: { row: row.id, field: 'qty' }, class: 'qty-input', 'aria-label': `${form.name}: filings`,
          }));
          controls.append(f);
        }

        const remove = el('button', { type: 'button', class: 'mini-btn danger', dataset: { remove: row.id } });
        remove.innerHTML = `${ICON.trash}<span>Remove</span>`;
        remove.addEventListener('click', (ev) => ev.stopPropagation());
        controls.append(remove);
        detail.append(controls);
      }

      wrap.append(detail);

      /* ---- row interactions (removal is handled by the delegated listener) ---- */
      main.addEventListener('click', (ev) => {
        if (ev.target.closest('input, select, button:not(.row-toggle), textarea, label')) return;
        state.openRows[row.id] = !state.openRows[row.id];
        render();
      });

      /* keyboard: Enter / Space on the row opens it */
      wrap.tabIndex = 0;
      wrap.setAttribute('role', 'group');
      wrap.setAttribute('aria-label', `${form.name} — ${E.inr(r.total)}`);
      wrap.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && ev.target === wrap) {
          state.openRows[row.id] = !state.openRows[row.id];
          render();
        }
      });

      list.append(wrap);
    });
  }

  /* =====================================================================
     RENDER — results
     ===================================================================== */
  function renderResults(results) {
    const tot = E.totals(results);
    const hasLate = tot.late > 0;
    // "overdue" = late and actually paying an additional fee (a waived filing is late but free)
    const paying = results.filter((r) => r.status === 'late' && (r.additional > 0 || r.blocked)).length;
    const waivedCount = tot.late - paying;

    $('total-payable').textContent = E.inr(tot.total);
    $('total-payable').classList.toggle('late', paying > 0);
    $('sum-normal').textContent = E.inr(tot.normal);
    $('sum-additional').textContent = E.inr(tot.additional);
    $('sum-late').textContent = paying > 0 ? String(paying) : (waivedCount > 0 ? `0 (+${waivedCount} waived)` : '0');

    const status = $('ticket-status');
    if (!results.length) { status.className = 'ticket-status'; status.textContent = '—'; }
    else if (paying > 0) { status.className = 'ticket-status late'; status.textContent = `${paying} overdue`; }
    else if (waivedCount > 0) { status.className = 'ticket-status ok'; status.textContent = `${waivedCount} late · waived`; }
    else { status.className = 'ticket-status ok'; status.textContent = 'All within time'; }

    $('total-sub').textContent = !results.length
      ? 'Add a form to see the statutory challan.'
      : hasLate
        ? (tot.additional === 0
          ? `${tot.count} form${tot.count === 1 ? '' : 's'} · late, but inside a waiver window — no additional fee`
          : `${tot.count} form${tot.count === 1 ? '' : 's'} · ${E.inr(tot.additional)} of this is additional fee on delay${waivedCount > 0 ? ` · ${waivedCount} waived` : ''}`)
        : `${tot.count} form${tot.count === 1 ? '' : 's'} · only the normal filing fee applies`;

    /* --- where the cost is --- */
    const pressure = $('pressure-list');
    pressure.innerHTML = '';
    const withCost = results.filter((r) => r.additional > 0).sort((a, b) => b.additional - a.additional).slice(0, 5);
    if (!withCost.length) {
      pressure.append(el('p', { class: 'pressure-empty', text: 'Nothing here is paying an additional fee yet. Keep the filing date ahead of the due dates to stay that way.' }));
    } else {
      const max = withCost[0].additional || 1;
      withCost.forEach((r) => {
        const rowEl = el('div', { class: 'pressure-row' });
        rowEl.append(el('span', { class: 'pressure-name', text: r.form.name }));
        const bar = el('div', { class: 'bar' });
        bar.append(el('i', { style: `--w:${Math.round((r.additional / max) * 100)}%` }));
        rowEl.append(bar);
        rowEl.append(el('span', { class: 'pressure-val', text: E.inr(r.additional) }));
        pressure.append(rowEl);
      });
    }

    /* --- if you delay further --- */
    const whatif = $('whatif-list');
    whatif.innerHTML = '';
    const offsets = [[0, 'Today'], [7, '+7 days'], [15, '+15 days'], [30, '+30 days'], [60, '+60 days'], [90, '+90 days']];
    const base = state.filingDate || new Date();
    offsets.forEach(([d, label]) => {
      const later = E.addDays(base, d);
      const t = E.totals(computeRows(later));
      const cell = el('div', { class: 'whatif-cell' });
      cell.append(el('div', { class: 'when', text: label }));
      cell.append(el('div', { class: 'val', text: E.inrCompact(t.total) }));
      const delta = t.total - tot.total;
      cell.append(el('div', { class: 'delta', text: delta > 0 ? '+' + E.inrCompact(delta) : '' }));
      whatif.append(cell);
    });

    /* --- agenda --- */
    renderAgenda();
  }

  function renderAgenda() {
    const ol = $('agenda-list');
    ol.innerHTML = '';
    const fy = state.assessmentYear;
    const fyEndNext = fy + 1;

    const items = [
      { d: E.mk(fyEndNext, 8, 30), t: 'Statutory AGM deadline', s: 's.96(1)' },
      { d: E.mk(fyEndNext, 9, 30), t: 'AOC-4 due (30 days from AGM)', s: 's.137(1)' },
      { d: E.mk(fyEndNext, 9, 30), t: 'ADT-1 due (15 days from AGM)', s: 's.139(1)' },
      { d: E.mk(fyEndNext, 10, 29), t: 'MGT-7 / MGT-7A due (60 days from AGM)', s: 's.92(4)' },
      { d: E.mk(fyEndNext, 4, 31), t: 'CSR-2 due', s: 'Rule 12(3), CSR Rules' },
      { d: E.mk(fyEndNext + 1, 5, 30), t: 'DPT-3 due (30 June of the following FY)', s: 'Rule 16(3)' },
      { d: E.mk(fyEndNext + 1, 5, 30), t: 'DIR-3 KYC Web due (every third FY)', s: 'Rule 12A(1)' },
    ];
    const adv = E.advanceTaxDates(fy, false);
    adv.forEach((a) => items.push({ d: a.date, t: `Advance tax ${a.label.toLowerCase()} (${a.pct}%)`, s: 'Sch. II, IT Act', tax: true }));
    if (state.agm) items.push({ d: state.agm, t: 'AGM held — holds the AOC-4 / MGT-7 clocks', s: 'your input' });

    if (state.incorporation) {
      items.push({ d: E.addDays(state.incorporation, 30), t: 'INC-22 due (30 days from incorporation)', s: 's.12(1)' });
      items.push({ d: E.addDays(state.incorporation, 180), t: 'INC-20A due (180 days from incorporation)', s: 's.10A' });
    }

    state.rows.forEach((row, i) => {
      const r = resultsCache[i];
      if (r && r.dueDate && !items.some((x) => +x.d === +r.dueDate && x.t.startsWith(r.form.name))) {
        items.push({ d: r.dueDate, t: `${r.form.name} — ${r.form.title}`, s: r.form.rule });
      }
    });

    items.sort((a, b) => a.d - b.d);
    const today = E.mk(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
    const upcoming = items.filter((x) => x.d >= today).slice(0, 7);
    const shown = upcoming.length ? upcoming : items.slice(-7);

    shown.forEach((x) => {
      const li = el('li', { class: x.d >= today && E.daysBetween(today, x.d) <= 30 ? 'soon' : '' });
      li.append(el('span', { class: 'when', text: E.fmtDate(x.d) }));
      const w = el('span', { class: 'what' });
      w.append(el('b', { text: x.t }));
      w.append(document.createTextNode(` · ${x.s}`));
      li.append(w);
      ol.append(li);
    });
    if (!shown.length) ol.append(el('li', { class: 'what', text: 'No dates to show.' }));
  }

  /* =====================================================================
     RENDER — explainer tables
     ===================================================================== */
  function renderRefTables() {
    const ta = $('ref-table-a');
    ta.innerHTML = '';
    const labels = [
      ['Less than ₹1,00,000', 200], ['₹1,00,000 – ₹4,99,999', 300], ['₹5,00,000 – ₹24,99,999', 400],
      ['₹25,00,000 – ₹99,99,999', 500], ['₹1 crore or more', 600],
    ];
    const current = state.structure === 'nocapital' ? 200 : E.normalFee(state.capital);
    labels.forEach(([l, f]) => {
      const tr = el('tr', { class: f === current ? 'hl' : '' });
      tr.append(el('td', { text: l }), el('td', { class: 'num', text: E.inr(f) }));
      ta.append(tr);
    });
    { const tr = el('tr', { class: state.structure === 'nocapital' ? 'hl' : '' }); tr.append(el('td', { text: 'No share capital' }), el('td', { class: 'num', text: E.inr(200) })); ta.append(tr); }

    const tb = $('ref-table-b');
    tb.innerHTML = '';
    const rows = [['Up to 30 days', '2×', '3×'], ['31 – 60 days', '4×', '6×'], ['61 – 90 days', '6×', '9×'], ['91 – 180 days', '10×', '15×'], ['Beyond 180 days', '12×', '18×']];
    rows.forEach(([p, a, h]) => {
      const tr = el('tr');
      tr.append(el('td', { class: 'nowrap', text: p }), el('td', { class: 'num', text: a }), el('td', { class: 'num higher', text: h }));
      tb.append(tr);
    });
    const s = el('tr');
    s.append(el('td', { class: 'nowrap', text: 's.139 / s.157 — to 15 days' }), el('td', { class: 'num', text: '1×' }), el('td', { class: 'num higher', text: '—' }));
    tb.append(s);
    const s2 = el('tr');
    s2.append(el('td', { class: 'nowrap', text: 's.139 / s.157 — 16 to 30 days' }), el('td', { class: 'num', text: '2×' }), el('td', { class: 'num higher', text: '3×' }));
    tb.append(s2);
  }

  /* =====================================================================
     RENDER — combobox
     ===================================================================== */
  let activeOption = -1;

  function filteredForms() {
    const q = state.search.trim().toLowerCase();
    const list = D.FORMS.filter((f) => !q || f.name.toLowerCase().includes(q) || f.title.toLowerCase().includes(q));
    const scored = list.sort((a, b) => {
      const an = a.name.toLowerCase().startsWith(q) ? 0 : a.name.toLowerCase().includes(q) ? 1 : 2;
      const bn = b.name.toLowerCase().startsWith(q) ? 0 : b.name.toLowerCase().includes(q) ? 1 : 2;
      return an - bn || a.name.localeCompare(b.name);
    });
    return scored.slice(0, 40);
  }

  function renderOptions() {
    const ul = $('form-options');
    const input = $('form-search');
    const list = filteredForms();
    ul.innerHTML = '';
    activeOption = -1;
    if (!list.length) {
      ul.append(el('li', { class: 'empty', text: 'No form matches that search.' }));
      ul.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      return;
    }
    list.forEach((f, i) => {
      const li = el('li', { role: 'option', id: `opt-${i}`, dataset: { formId: f.id } });
      li.append(el('span', { class: 'opt-name', text: f.name }));
      li.append(el('span', { class: 'opt-group', text: f.group }));
      ul.append(li);
    });
    ul.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  function hideOptions() {
    const ul = $('form-options');
    ul.hidden = true;
    $('form-search').setAttribute('aria-expanded', 'false');
    activeOption = -1;
  }

  /* Row controls are re-created on each render, so their handler lives on the container */
  function onLedgerChange(ev) {
    const t = ev.target;
    const rowId = t.dataset ? t.dataset.row : null;
    if (!rowId) return;
    const target = state.rows.find((x) => x.id === rowId);
    if (!target) return;
    if (t.dataset.branch) {
      target.branch = Object.assign({}, target.branch, { [t.dataset.branch]: t.value });
    } else if (t.dataset.field === 'eventDate') {
      target.eventDate = t.value;
    } else if (t.dataset.field === 'halfYear') {
      target.halfYear = t.value;
    } else if (t.dataset.field === 'manualDue') {
      state.manualDue[rowId] = t.value;
    } else if (t.dataset.field === 'qty') {
      target.qty = Math.max(1, Number(t.value) || 1);
    } else if (t.dataset.field === 'amount') {
      target.amount = parseAmount(t.value);
    }
    render();
  }

  function addForm(formId) {
    const form = D.FORMS.find((f) => f.id === formId);
    if (!form) return;
    if (form.id !== 'dir3kyc' && state.rows.some((r) => r.formId === formId)) {
      const existing = state.rows.find((r) => r.formId === formId);
      state.openRows[existing.id] = true;
      $('form-search').value = '';
      state.search = '';
      hideOptions();
      render();
      toast(`${form.name} is already in the ledger — opened it instead`);
      return;
    }
    if (form.id === 'dir3kyc' && state.rows.some((r) => r.formId === formId)) {
      const existing = state.rows.find((r) => r.formId === formId);
      state.openRows[existing.id] = true;
      $('form-search').value = '';
      state.search = '';
      hideOptions();
      render();
      toast('DIR-3 KYC stays one row — it covers every director');
      return;
    }
    const row = { id: 'r-' + Math.random().toString(36).slice(2, 9), formId, qty: form.defaults && form.defaults.qty || 1 };
    if (form.defaults && form.defaults.branch) row.branch = Object.assign({}, form.defaults.branch);
    state.rows.push(row);
    state.ledgerMode = null;   // manual edit — stop auto-regenerating
    state.openRows[row.id] = true;
    $('form-search').value = '';
    state.search = '';
    hideOptions();
    render();
  }

  function setPreset(name) {
    if (name === 'clear') { state.rows = []; state.openRows = {}; state.ledgerMode = null; render(); return; }
    const llp = state.structure === 'llp';
    const C = llp ? D.COMPLIANCE.llp : D.COMPLIANCE.company;
    let rows = [];
    if (name === 'annual') rows = C.annual.map((id) => ledgerRow(id, null, false));
    else if (name === 'kyc') rows = ['dir3kyc'].map((id) => ledgerRow(id, null, false));
    else if (name === 'incorporation') rows = C.inc.map((id) => ledgerRow(id, incFYOf(state.incorporation), true));
    else if (name === 'adjudication' && !llp) rows = ['aoc4', 'mgt7', 'aoc4xbrl', 'mgt7a'].map((id) => ledgerRow(id, null, false));
    state.rows = rows.filter(Boolean);
    state.openRows = {};
    state.ledgerMode = null;
    render();
  }

  function setStructure(val) {
    if (state.structure === val) return;
    state.structure = val;
    // A pristine default ledger follows the entity type
    const ids = state.rows.map((r) => r.formId).sort().join(',');
    if (val === 'llp' && ids === 'adt1,aoc4,mgt7') {
      state.rows = D.COMPLIANCE.llp.annual.map((id) => ledgerRow(id, null, false)).filter(Boolean);
      state.ledgerMode = null;
    } else if (val !== 'llp' && ids === 'llp11,llp8') {
      state.rows = DEFAULT_ROWS.map((r) => Object.assign({}, r));
      state.ledgerMode = null;
    }
    syncCompliance();
    render();
  }

  /* =====================================================================
     Compliance history — incorporation stage, then annual (first AGM onward)
     ===================================================================== */
  function fyLabel(y) { return `FY ${y}-${String(y + 1).slice(2)}`; }

  // The financial year (April-March) that contains a date
  function incFYOf(d) {
    if (!d) return null;
    return d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  }

  // The questions apply once an incorporation date is set and the review year
  // is the incorporation year or later
  function complianceApplicable() {
    const from = incFYOf(state.incorporation);
    return from !== null && from <= state.assessmentYear;
  }

  function entityCompliance() {
    return (state.structure === 'llp') ? D.COMPLIANCE.llp : D.COMPLIANCE.company;
  }

  function ledgerRow(formId, fy, firstAuditor) {
    const form = D.FORMS.find((f) => f.id === formId);
    if (!form) return null;
    const row = { id: 'r-' + Math.random().toString(36).slice(2, 9), formId, qty: 1 };
    if (fy) row.fy = fy;
    if (form.defaults && form.defaults.branch) row.branch = Object.assign({}, form.defaults.branch);
    const incFY = incFYOf(state.incorporation);
    if (formId === 'adt1') {
      if (firstAuditor) row.label = 'ADT-1 (first auditor)';
      // ADT-1 is due 15 days from the appointing meeting. First auditor: the
      // Board appointment (s.139(6)) -> eventDate = incorporation. Later years:
      // the AGM — the first AGM by 31 December (s.96(1)), later AGMs 30 September.
      const y = fy || state.assessmentYear;
      if (state.agm && (!fy || fy === state.assessmentYear)) row.eventDate = dateToIso(state.agm);
      else if (firstAuditor) row.eventDate = dateToIso(state.incorporation);
      else if (incFY !== null && y === incFY) row.eventDate = dateToIso(E.mk(y + 1, 11, 31));
      else row.eventDate = dateToIso(E.mk(y + 1, 8, 30));
    }
    if (formId === 'llp3') row.eventDate = dateToIso(state.incorporation);
    return row;
  }

  // Build the ledger for a compliance mode:
  //   'full'          — incorporation-stage forms + every annual year
  //   'annualBacklog' — annual forms only, from the incorporation FY to the review year
  function buildBacklogRows(mode) {
    const from = incFYOf(state.incorporation);
    const to = state.assessmentYear;
    if (from === null || to < from) return null;
    const C = entityCompliance();
    const rows = [];
    const add = (formId, fy, firstAuditor) => { const r = ledgerRow(formId, fy, firstAuditor); if (r) rows.push(r); };
    if (mode === 'full') C.inc.forEach((id) => add(id, from, true));
    for (let y = from; y <= to; y++) C.annual.forEach((id) => add(id, y, false));
    (C.periodic || []).forEach((id) => add(id, null, false));
    return rows;
  }

  function regenerateLedger() {
    if (!state.ledgerMode) return;
    if (state.ledgerMode === 'review') {
      state.rows = entityCompliance().annual.map((id) => ledgerRow(id, null, false)).filter(Boolean);
    } else {
      const rows = buildBacklogRows(state.ledgerMode);
      if (rows) state.rows = rows;
    }
    state.openRows = {};
  }

  function derivedMode() {
    if (state.incFiled === false) return 'full';
    return state.annualFiled ? 'review' : 'annualBacklog';
  }

  function setIncFiled(answer) {
    state.incFiled = answer;
    if (!answer) state.annualFiled = null;
    else if (state.annualFiled === null) state.annualFiled = false;
    state.ledgerMode = derivedMode();
    syncCompliance(true);
    render();
    const from = incFYOf(state.incorporation);
    if (!answer) {
      toast(`Backlog loaded — every form pending from ${fyLabel(from)} through ${fyLabel(state.assessmentYear)}, including the incorporation-stage filings`);
    } else {
      toast(`Incorporation filings marked done — now checking the annual filings from the first AGM (${fyLabel(from)})`);
    }
  }

  function setAnnualFiled(answer) {
    state.annualFiled = answer;
    state.ledgerMode = derivedMode();
    syncCompliance(true);
    render();
    const from = incFYOf(state.incorporation);
    toast(answer
      ? `Showing the filings pending for ${fyLabel(state.assessmentYear)}`
      : `Backlog loaded — annual filings pending from ${fyLabel(from)} through ${fyLabel(state.assessmentYear)}`);
  }

  // Refresh the questions, and load the matching ledger the first time they apply
  // (or whenever the range changes while a ledger mode is active)
  function syncCompliance(silent) {
    const box = $('compliance-history');
    if (!box) return;
    const applicable = complianceApplicable();
    box.hidden = !applicable;
    if (!applicable) { state.incFiled = null; state.annualFiled = null; state.ledgerMode = null; return; }

    const C = entityCompliance();
    const from = incFYOf(state.incorporation);
    const to = state.assessmentYear;

    $('compliance-inc-q').textContent = `Were the incorporation-stage filings done? ${C.incLabel}`;
    $('compliance-inc-list').textContent = C.incHint;

    const firstTime = state.incFiled === null;
    if (firstTime) { state.incFiled = false; state.annualFiled = null; state.ledgerMode = 'full'; }

    const annualStep = $('compliance-annual-step');
    if (state.incFiled) {
      annualStep.hidden = false;
      $('compliance-annual-q').textContent = state.structure === 'llp'
        ? `Were the annual filings for ${fyLabel(from)} up to ${fyLabel(to)} made? ${C.annualLabel}`
        : `Were the annual filings from the first AGM (${fyLabel(from)}) up to ${fyLabel(to)} made? ${C.annualLabel}`;
      $('compliance-annual-list').textContent = C.annualHint;
      if (state.annualFiled === null) state.annualFiled = false;
    } else {
      annualStep.hidden = true;
      state.annualFiled = null;
    }

    if (firstTime || (state.ledgerMode && state.ledgerMode !== derivedMode())) {
      state.ledgerMode = derivedMode();
    }
    if (firstTime || state.ledgerMode) regenerateLedger();

    if (!silent && firstTime) {
      toast(`Backlog loaded — every form pending from ${fyLabel(from)} through ${fyLabel(to)}. Switch to "Yes — filed" if the incorporation filings were made.`);
    }

    let hint;
    if (state.incFiled === false) {
      hint = `Showing every form pending from ${fyLabel(from)} through ${fyLabel(to)} — the incorporation-stage filings and every annual filing since.`;
    } else if (state.annualFiled) {
      hint = `Showing the filings pending for ${fyLabel(to)} — the review year.`;
    } else {
      hint = `Showing the annual filings pending from the first AGM (${fyLabel(from)}) through ${fyLabel(to)}.`;
    }
    $('compliance-hint').textContent = hint + (state.structure === 'llp'
      ? ''
      : ' Half-yearly forms (MSME-1, PAS-6) are company-specific — add them from the search if your company files them.');
  }

  /* =====================================================================
     Actions: copy / CSV / toast / theme
     ===================================================================== */
  let resultsCache = [];

  function summaryText() {
    const tot = E.totals(resultsCache);
    const lines = [];
    lines.push('MCA FEE & PENALTY SUMMARY');
    lines.push(`Filing date: ${E.fmtDate(state.filingDate)}`);
    lines.push(`Nominal capital: ${state.structure === 'nocapital' ? 'no share capital' : E.inr(state.capital)}`);
    lines.push(`Financial year: FY ${state.assessmentYear}-${String(state.assessmentYear + 1).slice(2)}`);
    lines.push('');
    lines.push('Form | Due date | Delay (days) | Normal fee | Additional fee | Total');
    resultsCache.forEach((r) => {
      lines.push(`${r.form.name} | ${r.dueDate ? E.fmtDate(r.dueDate) : '—'} | ${r.status === 'late' ? r.delayDays : 0} | ${E.inr(r.normal * r.qty)} | ${E.inr(r.additional * r.qty)} | ${E.inr(r.total)}`);
    });
    lines.push('');
    lines.push(`Normal filing fees: ${E.inr(tot.normal)}`);
    lines.push(`Additional fee on delay: ${E.inr(tot.additional)}`);
    lines.push(`TOTAL CHALLAN: ${E.inr(tot.total)}`);
    lines.push('');
    lines.push('Computed from the Companies (Registration Offices and Fees) Rules, 2014 — Table A, Table B, Item VII. Verify on MCA V3 before paying.');
    return lines.join('\n');
  }

  function hasClipboard() {
    return typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext;
  }

  async function copySummary() {
    const text = summaryText();
    try {
      if (hasClipboard()) {
        await navigator.clipboard.writeText(text);
        $('copy-note').textContent = 'Summary copied to the clipboard.';
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.append(ta);
        ta.select();
        const ok = document.execCommand && document.execCommand('copy');
        ta.remove();
        $('copy-note').textContent = ok ? 'Summary copied to the clipboard.' : 'Select the summary in the download and copy it manually.';
      }
    } catch (_) {
      $('copy-note').textContent = 'Copying is blocked in this browser — download the CSV instead.';
    }
    setTimeout(() => { $('copy-note').textContent = ''; }, 4000);
  }

  function downloadCsv() {
    const head = ['Form', 'Title', 'Due date', 'Delay (days)', 'Status', 'Normal fee', 'Additional fee', 'Quantity', 'Total', 'Rule'];
    const rows = resultsCache.map((r) => [
      r.form.name, r.form.title, r.dueDate ? E.toISO(r.dueDate) : '',
      r.status === 'late' ? r.delayDays : 0, r.status,
      r.normal * r.qty, r.additional * r.qty, r.qty, r.total, r.form.rule,
    ]);
    const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `mca-fee-summary-${E.toISO(state.filingDate)}.csv`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  let toastTimer = null;
  function toast(msg) {
    let t = document.querySelector('.toast');
    if (!t) { t = el('div', { class: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(t); }
    t.textContent = msg;
    requestAnimationFrame(() => t.classList.add('show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = state.theme === 'dark' ? '#111013' : '#f4f1ea';
  }

  /* =====================================================================
     main render
     ===================================================================== */
  function render() {
    resultsCache = computeRows();
    syncInputs();
    // A re-render rebuilds the ledger; never let it re-open a list the user closed
    if ($('form-options') && !$('form-options').hidden && !state.search.trim()) hideOptions();
    renderLedger(resultsCache);
    renderResults(resultsCache);
    renderRefTables();
    persist();
  }

  /* =====================================================================
     wire it up
     ===================================================================== */
  function init() {
    const restored = restore();
    if (!restored) state.rows = DEFAULT_ROWS.map((r) => Object.assign({}, r));

    // theme: stored → OS preference
    if (!restored) state.theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    applyTheme();

    renderYearSelect();
    renderKycCycleSelect();

    /* structure */
    document.querySelectorAll('.seg[data-field="structure"] [role="radio"]').forEach((b) => {
      b.addEventListener('click', () => setStructure(b.dataset.value));
      b.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
          ev.preventDefault();
          const all = [...b.parentElement.querySelectorAll('[role="radio"]')];
          const i = all.indexOf(b);
          all[(i + (ev.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length].focus();
        }
      });
    });

    /* compliance history — incorporation filings, then annual filings */
    document.querySelectorAll('.seg[data-field="compInc"] [role="radio"]').forEach((b) => {
      b.addEventListener('click', () => setIncFiled(b.dataset.value === 'yes'));
      b.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
          ev.preventDefault();
          const all = [...b.parentElement.querySelectorAll('[role="radio"]')];
          const i = all.indexOf(b);
          all[(i + (ev.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length].focus();
        }
      });
    });
    document.querySelectorAll('.seg[data-field="compAnnual"] [role="radio"]').forEach((b) => {
      b.addEventListener('click', () => setAnnualFiled(b.dataset.value === 'yes'));
      b.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
          ev.preventDefault();
          const all = [...b.parentElement.querySelectorAll('[role="radio"]')];
          const i = all.indexOf(b);
          all[(i + (ev.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length].focus();
        }
      });
    });

    /* capital */
    const cap = $('capital');
    cap.addEventListener('input', () => {
      const n = parseAmount(cap.value);
      state.capital = n;
      const pos = cap.selectionStart;
      const before = cap.value.length;
      cap.value = fmtInput(n || 0);
      const after = cap.value.length;
      if (pos !== null) cap.setSelectionRange(Math.max(0, pos + (after - before)), Math.max(0, pos + (after - before)));
      render();
    });
    cap.addEventListener('blur', () => { cap.value = fmtInput(state.capital); });

    $('filing-date').addEventListener('change', (e) => {
      state.filingDate = isoToDate(e.target.value) || new Date();
      render();
    });
    $('agm-date').addEventListener('change', (e) => { state.agm = isoToDate(e.target.value); render(); });
    $('incorporation-date').addEventListener('change', (e) => { state.incorporation = isoToDate(e.target.value); syncCompliance(); render(); });
    $('assessment-year').addEventListener('change', (e) => { state.assessmentYear = Number(e.target.value); syncCompliance(); render(); });
    $('kyc-cycle').addEventListener('change', (e) => { state.kycStartYear = Number(e.target.value); render(); });
    $('dm-count').addEventListener('input', (e) => { state.dmCount = Math.max(0, Number(e.target.value) || 0); render(); });
    $('kyc-people').addEventListener('input', (e) => { state.kycPeople = e.target.value; persist(); });

    /* presets */
    document.querySelectorAll('[data-preset]').forEach((b) => {
      b.addEventListener('click', () => setPreset(b.dataset.preset));
    });

    /* combobox */
    let listOpen = false;
    const search = $('form-search');
    search.addEventListener('focus', () => { listOpen = true; renderOptions(); });
    search.addEventListener('blur', () => { setTimeout(() => { if (!document.activeElement || document.activeElement.id !== 'form-search') { listOpen = false; hideOptions(); } }, 120); });
    search.addEventListener('input', () => { state.search = search.value; listOpen = true; if (search.value.trim()) renderOptions(); else hideOptions(); });
    search.addEventListener('keydown', (ev) => {
      const ul = $('form-options');
      const opts = [...ul.querySelectorAll('[role="option"]')];
      if (ev.key === 'ArrowDown' && opts.length) {
        ev.preventDefault();
        activeOption = Math.min(activeOption + 1, opts.length - 1);
      } else if (ev.key === 'ArrowUp' && opts.length) {
        ev.preventDefault();
        activeOption = Math.max(activeOption - 1, 0);
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        if (activeOption >= 0 && opts[activeOption]) addForm(opts[activeOption].dataset.formId);
        else if (opts.length) addForm(opts[0].dataset.formId);
        return;
      } else if (ev.key === 'Escape') {
        hideOptions();
        return;
      } else {
        return;
      }
      opts.forEach((o, i) => o.setAttribute('aria-selected', String(i === activeOption)));
      if (opts[activeOption]) {
        opts[activeOption].scrollIntoView({ block: 'nearest' });
        search.setAttribute('aria-activedescendant', opts[activeOption].id);
      }
    });
    $('form-options').addEventListener('click', (ev) => {
      const li = ev.target.closest('[data-form-id]');
      if (li) addForm(li.dataset.formId);
    });
    document.addEventListener('click', (ev) => {
      if (!ev.target.closest('#combobox')) hideOptions();
    });

    /* ledger rows — one delegated listener survives every re-render */
    $('ledger-list').addEventListener('change', onLedgerChange);
    $('ledger-list').addEventListener('click', (ev) => {
      const rm = ev.target.closest('[data-remove]');
      if (!rm) return;
      const id = rm.dataset.remove;
      state.rows = state.rows.filter((x) => x.id !== id);
      delete state.openRows[id];
      state.ledgerMode = null;
      render();
    });

    /* results actions */
    $('copy-summary').addEventListener('click', copySummary);
    $('download-csv').addEventListener('click', downloadCsv);

    /* theme */
    $('theme-toggle').addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      applyTheme();
      persist();
    });

    syncCompliance(true);
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

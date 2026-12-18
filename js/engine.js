/* =============================================================================
   MCA Fee & Penalty Calculator — Engine
   Pure functions. No DOM. Exposed as window.MCA_ENGINE (and module.exports).
   ============================================================================= */

const MCA_ENGINE = (() => {
  'use strict';

  const D = (typeof DATA !== 'undefined') ? DATA
    : (typeof require !== 'undefined' ? require('./data.js') : null);

  const MS_DAY = 86400000;

  /* ---------------------------------------------------------------- dates -- */
  function mk(y, m, d) { return new Date(y, m, d, 0, 0, 0, 0); }

  function daysBetween(a, b) {
    if (!a || !b) return null;
    return Math.round((mk(b.getFullYear(), b.getMonth(), b.getDate())
      - mk(a.getFullYear(), a.getMonth(), a.getDate())) / MS_DAY);
  }

  function addDays(d, n) {
    const r = new Date(d.getTime());
    r.setDate(r.getDate() + n);
    return mk(r.getFullYear(), r.getMonth(), r.getDate());
  }

  function addMonthsToEnd(d, n) {
    // Move to the last day of (month index of d + n)
    const y = d.getFullYear();
    const m = d.getMonth();
    return mk(new Date(y, m + n + 1, 0).getFullYear(), new Date(y, m + n + 1, 0).getMonth(), new Date(y, m + n + 1, 0).getDate());
  }

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function fmtDate(d) {
    if (!d) return '—';
    return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  }

  function toISO(d) {
    if (!d) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function parseISO(s) {
    if (!s) return null;
    const p = String(s).split('-');
    if (p.length !== 3) return null;
    const d = mk(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d.getTime()) ? null : d;
  }

  /* ------------------------------------------------------------- money ----- */
  function inr(n) {
    if (n === null || n === undefined || isNaN(n)) return '—';
    return '₹' + Math.round(n).toLocaleString('en-IN');
  }
  function inrCompact(n) {
    const a = Math.abs(n);
    if (a >= 10000000) return '₹' + (n / 10000000).toFixed(2).replace(/\.?0+$/, '') + ' Cr';
    if (a >= 100000) return '₹' + (n / 100000).toFixed(2).replace(/\.?0+$/, '') + ' L';
    return inr(n);
  }

  /* ------------------------------------------------------ normal fee ------- */
  function normalFee(capital) {
    if (capital === null || capital === undefined || isNaN(capital)) return 0;
    const slab = D.NORMAL_FEE_SLABS.find((s) => capital < s.upTo) || D.NORMAL_FEE_SLABS[D.NORMAL_FEE_SLABS.length - 1];
    return slab.fee;
  }
  function normalFeeSlabLabel(capital) {
    if (!capital || capital < 0) return '—';
    if (capital < 100000) return 'less than ₹1,00,000';
    if (capital < 500000) return '₹1,00,000 – ₹4,99,999';
    if (capital < 2500000) return '₹5,00,000 – ₹24,99,999';
    if (capital < 10000000) return '₹25,00,000 – ₹99,99,999';
    return '₹1 crore or more';
  }

  /* LLP Annexure A normal fee — by partners' total contribution (G.S.R. 109(E)) */
  function llpNormalFee(contribution) {
    const c = (contribution === null || contribution === undefined || isNaN(contribution)) ? 0 : contribution;
    const slab = D.LLP_FEE_SLABS.find((s) => c <= s.upTo) || D.LLP_FEE_SLABS[D.LLP_FEE_SLABS.length - 1];
    return slab.fee;
  }
  function llpSlabLabel(contribution) {
    const c = (contribution === null || contribution === undefined || isNaN(contribution)) ? 0 : contribution;
    if (c <= 100000) return 'up to ₹1,00,000';
    if (c <= 500000) return '₹1,00,001 – ₹5,00,000';
    if (c <= 1000000) return '₹5,00,001 – ₹10,00,000';
    if (c <= 2500000) return '₹10,00,001 – ₹25,00,000';
    if (c <= 10000000) return '₹25,00,001 – ₹1,00,00,000';
    return 'above ₹1,00,00,000';
  }

  /* ------------------------------------------- Table B multiplier ---------- */
  function tableBRow(delayDays) {
    if (delayDays <= 30) return D.TABLE_B[0];
    if (delayDays <= 60) return D.TABLE_B[1];
    if (delayDays <= 90) return D.TABLE_B[2];
    if (delayDays <= 180) return D.TABLE_B[3];
    return D.TABLE_B[4];
  }

  /* ------------------------------------------------ due-date resolution --- */
  /**
   * @param form   form definition from DATA.FORMS
   * @param ctx    { agm, agmMode, eventDate, assessmentYear, halfYear, capitalValid }
   * @returns { base: Date|null, label: string, error?: string }
   */
  function resolveDue(form, ctx) {
    const rule = form.due.rule || 'section';
    const add = form.due.add || { days: 0 };

    // Fixed-date forms (CSR-2, DPT-3, LLP 8/11, INC-22A)
    if (form.due.fixed) {
      const f = form.due.fixed;
      const y = (f.fy === 'calendar') ? (ctx.calendarYear || new Date().getFullYear())
        : (f.fy === 'following') ? ctx.assessmentYear + 1
          : ctx.assessmentYear;
      return { base: mk(y, f.month - 1, f.day), label: `${f.day} ${MONTHS[f.month - 1]} ${y}`, assessesOn: 'fixed' };
    }

    if (form.due.kycyear) {
      // Rule 12A(1): 30 June of the year following every third consecutive FY
      const start = ctx.kycStartYear;
      if (!start) return { base: null, label: 'Enter the start FY of the triennial cycle' };
      const third = start + 2;
      const next = mk(third + 1, 5, 30);
      const closing = mk(third + 3, 5, 30);
      const picking = (ctx.filingDate && ctx.filingDate > next && ctx.filingDate <= closing) ? closing : next;
      return { base: picking, label: `${fmtDate(picking)} (cycle from FY ${start}-${String(start + 1).slice(2)})` };
    }

    if (form.halfyearBases) {
      // FY runs 1 Apr assessmentYear -> 31 Mar assessmentYear+1.
      // A form may fix the due date by calendar (MSME-1: 31 Oct / 30 Apr under the 2019 Order);
      // otherwise the due date is the half-year end plus the statutory window (PAS-6: 60 days).
      const he = form.halfYearDue;
      const hd = form.halfYearEnds || {};
      if (he) {
        const m = ctx.halfYear === 'sep' ? he.sep : he.mar;
        const due = mk(ctx.assessmentYear + 1, m.month - 1, m.day);
        return {
          base: due,
          halfYearSpan: ctx.halfYear === 'sep'
            ? `1 Apr – 30 Sep ${ctx.assessmentYear + 1}`
            : `1 Oct ${ctx.assessmentYear} – 31 Mar ${ctx.assessmentYear + 1}`,
          label: fmtDate(due),
        };
      }
      const sepEnd = hd.sep || { month: 9, day: 30 };
      const marEnd = hd.mar || { month: 3, day: 31 };
      const e = ctx.halfYear === 'sep' ? sepEnd : marEnd;
      const hyEnd = mk(ctx.assessmentYear + 1, e.month - 1, e.day);
      const due = addDays(hyEnd, add.days || 0);
      return {
        base: due,
        halfYearSpan: ctx.halfYear === 'sep'
          ? `1 Apr – ${e.day} ${MONTHS[e.month - 1]} ${ctx.assessmentYear + 1}`
          : `1 Oct ${ctx.assessmentYear} – ${e.day} ${MONTHS[e.month - 1]} ${ctx.assessmentYear + 1}`,
        label: fmtDate(due),
      };
    }

    // AGM-based forms
    if (form.due.base === 'agm') {
      const mode = ctx.agmMode || 'holding';
      if (mode === 'opc') {
        return {
          base: null, noDue: true,
          label: 'No AGM required — derive from s.137 / s.92 instead (AOC-4: 30 days from the AGM date; for OPCs the Registry applies 180 days / 27 September for AOC-4 and 60 days / 28 November for MGT-7A)',
        };
      }
      if (mode === 'no_such' && form.id === 'aoc4') {
        // s.137(1) proviso: if the AGM is not held, the deadline is 30 September + 30 days
        const lim = addDays(mk(ctx.assessmentYear + 1, 8, 30), 30);
        return { base: lim, label: fmtDate(lim) + ' (AGM not held — s.137(1) proviso)', special: 'no_agm' };
      }
      let agm = ctx.agm;
      let labelNote = ' (actual AGM date)';
      if (!agm) {
        // s.96(1): the first AGM is held within 9 months of the close of the first
        // financial year — 31 December for a 31 March year-end, not 30 September.
        if (ctx.firstFy !== undefined && ctx.firstFy !== null && ctx.assessmentYear === ctx.firstFy) {
          agm = mk(ctx.assessmentYear + 1, 11, 31);
          labelNote = ' (statutory first AGM date — 31 December, nine months from the close of the first FY)';
        } else {
          agm = mk(ctx.assessmentYear + 1, 8, 30);
          labelNote = ' (statutory AGM date 30 September)';
        }
      }
      const base = addDays(agm, add.days || 0);
      return { base, label: fmtDate(base) + labelNote };
    }

    // Auditor appointment meeting
    if (form.due.base === 'auditor_appointment') {
      const d = ctx.auditorMeeting || ctx.eventDate;
      if (!d) return { base: null, label: 'Enter the date of the appointing AGM / Board meeting' };
      const base = addDays(d, add.days || 0);
      return { base, label: fmtDate(base) };
    }

    // First auditor (section 139(6) / 139(7))
    if (form.due.base === 'first_auditor') {
      if (!ctx.incorporation) return { base: null, label: 'Enter the date of incorporation' };
      const n = form.id === 'adt1_first'
        ? (ctx.auditorKind === 'members_90' ? 90 : ctx.auditorKind === 'govt_cag_60' ? 60 : ctx.auditorKind === 'govt_board_30' ? 90 : ctx.auditorKind === 'govt_members_60' ? 150 : 30)
        : 30;
      const base = addDays(ctx.incorporation, n);
      return { base, label: fmtDate(base) + ` (${n} days from incorporation)` };
    }

    if (form.due.base === 'agm_extension') {
      // s.96(1): the AGM must be held within 9 months of the close of the FY; the Registrar may
      // extend by up to 3 months, so the application has to be in before the 9-month window closes.
      const fyEnd = mk(ctx.assessmentYear + 1, 2, 31);
      const nineMonth = addMonthsToEnd(fyEnd, 9);
      return { base: nineMonth, label: fmtDate(nineMonth) + ' (nine months from the close of the FY)' };
    }

    if (form.due.base === 'fy') {
      const days = add.days || 0;
      const base = addDays(mk(ctx.assessmentYear + 1, 2, 31), days);
      return { base, label: fmtDate(base) };
    }

    if (form.due.base === 'registration') {
      if (!ctx.incorporation) return { base: null, label: 'Enter the date of incorporation' };
      const base = addDays(ctx.incorporation, add.days || 0);
      return { base, label: fmtDate(base) };
    }

    if (form.due.base === 'event') {
      if (!ctx.eventDate) return { base: null, label: 'Enter the date of the event' };
      const base = addDays(ctx.eventDate, add.days || 0);
      return { base, label: fmtDate(base) };
    }

    // manual
    return { base: ctx.manualDue || null, label: ctx.manualDue ? fmtDate(ctx.manualDue) + ' (manual)' : 'Enter the due date yourself', manual: true };
  }

  /* --------------------------------------------------- compute one form --- */
  /**
   * result = {
   *   form, dueDate, delayDays, status:'ok'|'due'|'late'|'noduedate'|'error',
   *   normal, additional, total, multipleLabel, detail[], warnings[]
   * }
   */
  function computeForm(form, row, ctx) {
    const capital = ctx.capital;
    const filing = ctx.filingDate;
    const warnings = [];
    const due = resolveDue(form, ctx);

    const out = {
      id: row.id, form, qty: Math.max(1, Number(row.qty) || 1),
      dueDate: due.base, dueLabel: due.label, halfYearSpan: due.halfYearSpan || null,
      delayDays: 0, status: 'ok', normal: 0, additional: 0, total: 0,
      multipleLabel: '—', detail: [], warnings, noDue: !!due.noDue,
    };

    /* ---- Flat, date-independent fees ---- */
    // DIR-3 KYC event-based re-filing (Item VII(iii)) — ₹500 whenever filed, irrespective of the cycle
    if (form.cat === 'dir3kyc' && row.branch && row.branch.kyc === 'update') {
      out.normal = 500;
      out.additional = 0;
      out.total = 500 * out.qty;
      out.status = 'ok';
      out.dueLabel = 'Event-based filing under Rule 12A(2) — 30 days from the change';
      out.detail.push({ k: 'Item VII (iii) — per filing', v: inr(500) });
      return out;
    }

    if (!filing) { out.status = 'nodate'; return out; }
    if (!due.base) {
      // A one-time application (STK-2, RUN) has no due date at all — it is never "late"
      if (form.cat === 'fixed' && form.due.base === 'manual') {
        out.status = 'ok';
        out.normal = form.fee || 0;
        out.total = out.normal * out.qty;
        out.detail.push({ k: 'Flat statutory fee', v: inr(out.normal) });
        return out;
      }
      out.status = 'noduedate';
      return out;
    }

    const delay = daysBetween(due.base, filing);

    /* ---- Already filed in time (or an application made before the window closes) ---- */
    if (delay <= 0) {
      out.status = 'ok';
      out.normal = baseNormalFee(form, capital);
      out.additional = 0;
      out.total = out.normal * out.qty;
      out.detail.push({ k: 'Normal filing fee', v: inr(out.normal) });
      out.detail.push({ k: 'Additional fee', v: (delay === 0 || form.isApplication) ? 'Nil' : 'Nil — filed within time' });
      return out;
    }

    out.status = delay === 0 ? 'due' : 'late';
    out.delayDays = delay;

    /* ---- Waiver window: no additional fee inside the window ---- */
    const waiver = waiverFor(form, ctx);
    const inWaiver = !!(waiver && filing <= waiver.untilDate);
    const pastWaiver = !!(waiver && filing > waiver.untilDate);

    /* ---- Civil-penalty exposure (adjudicated separately, not part of the challan) ---- */
    if (D.ADJ_PENALTY && D.ADJ_PENALTY[form.id]) warnings.push(D.ADJ_PENALTY[form.id]);

    switch (form.cat) {
      /* -------------------------------------------------- Table B forms --- */
      case 'ordinary': {
        let n = baseNormalFee(form, capital);
        out.normal = n;
        const multiplier = multiplierFor(form, delay, row);
        out.multipleLabel = multiplier.label;
        out.additional = n * multiplier.value;
        out.detail.push({ k: 'Normal filing fee (Table A)', v: inr(n) });
        out.detail.push({ k: `Additional fee — ${multiplier.label}`, v: inr(out.additional) });
        if (delay > 0 && delay <= 15 && !form.events139_157) {
          warnings.push('Filing beyond the due date — Table B applies from the first day of default.');
        }
        break;
      }

      /* --------------------------------- s.92 / s.137 forms — Clause D --- */
      case 'daily': {
        const n = baseNormalFee(form, capital);
        const perDay = D.FLAT_PER_DAY || 100;
        out.normal = n;
        out.multipleLabel = `₹${perDay}/day`;
        out.additional = perDay * delay;
        out.detail.push({ k: 'Normal filing fee (Table A)', v: inr(n) });
        out.detail.push({ k: `Additional fee — ${delay} day(s) × ₹${perDay} (Clause D)`, v: inr(out.additional) });
        break;
      }

      /* ------------------------------ Charges — Clause E (ad valorem) ---- */
      case 'charges': {
        // Annexure Clause E(b)(B) (G.S.R. 340(E), Third Amendment Rules 2019, w.e.f. 01.08.2019):
        //   up to 30 days  -> 3× (small/OPC) or 6× (others) normal fee; no ad valorem
        //   more than 30 and up to 90 days -> 3×/6× plus ad valorem 0.025% (small/OPC)
        //     or 0.05% (others) of the amount secured, capped at ₹1 lakh / ₹5 lakh
        // Beyond 120 days from creation (90 days after the due date) the Registrar's
        // window closes — CHG-8 under s.87.
        const n = baseNormalFee(form, capital);
        out.normal = n;
        const secured = Number(row.amount) || 0;
        const small = row.branch && row.branch.charges === 'small';
        const mult = small ? 3 : 6;
        const inAdvaloremBand = delay > 30;
        const rate = small ? 0.00025 : 0.0005;
        const cap = small ? 100000 : 500000;
        const band = delay <= 30 ? 'up to 30 days' : (delay <= 90 ? 'more than 30 and up to 90 days' : 'beyond 90 days');
        const advalorem = inAdvaloremBand ? Math.min(secured * rate, cap) : 0;
        out.multipleLabel = inAdvaloremBand ? `${mult}× + ad valorem` : `${mult}×`;
        out.additional = n * mult + advalorem;
        out.detail.push({ k: 'Normal filing fee (Table A)', v: inr(n) });
        out.detail.push({ k: `Additional fee — ${mult}× (${band})`, v: inr(n * mult) });
        if (inAdvaloremBand) {
          if (secured > 0) {
            out.detail.push({ k: `Ad valorem — ${(rate * 100).toFixed(3)}% of ${inr(secured)}${secured * rate > cap ? ` (capped at ${inr(cap)})` : ''}`, v: inr(advalorem) });
          } else {
            out.detail.push({ k: 'Ad valorem', v: 'Enter the amount secured to compute' });
          }
        }
        if (delay > 90) {
          out.blocked = true;
          warnings.push('More than 120 days have passed since the charge was created. Direct ROC registration is barred — apply to the Regional Director in Form CHG-8 under s.87.');
        }
        break;
      }

      case 'inc22A': {
        // Rule 25A(2): e-Form ACTIVE filed after the deadline is marked ACTIVE Compliant
        // on payment of a flat ₹10,000 — no additional fee on top.
        out.normal = 10000;
        out.additional = 0;
        out.multipleLabel = 'Flat ₹10,000';
        out.detail.push({ k: 'e-Form ACTIVE — fee in the delayed case (Item VIII)', v: inr(10000) });
        out.detail.push({ k: 'Additional fee', v: 'None — the ₹10,000 is flat' });
        warnings.push('Rule 25A(2): a company filing e-Form ACTIVE after the deadline is marked ACTIVE Compliant on payment of a flat ₹10,000. Its SH-7, PAS-3, DIR-12, INC-22 and INC-28 filings stay blocked until it does.');
        break;
      }

      case 'events139_157': {
        // Table B sub-item 2: "Upto 15 days (s.139 and s.157) — one time of normal fees",
        // "More than 15 days and up to 30 days (sections 139 and 157) — 2 times". The normal
        // fee itself is Table A by nominal capital (item 5), as for any other document.
        const n = baseNormalFee(form, capital);
        out.normal = n;
        let mult, lbl;
        if (delay <= 15) { mult = 1; lbl = '1× (up to 15 days)'; }
        else if (delay <= 30) { mult = 2; lbl = '2× (16–30 days)'; }
        else { const r = tableBRow(delay); mult = r.multiple; lbl = `${r.multiple}× (Table B)`; }
        out.multipleLabel = lbl;
        out.additional = n * mult;
        out.detail.push({ k: 'Normal filing fee (Table A)', v: inr(n) });
        out.detail.push({ k: `Additional fee — ${lbl}`, v: inr(out.additional) });
        break;
      }

      case 'agmDelay': {
        out.normal = 5000;
        const r = tableBRow(delay);
        out.multipleLabel = `${r.multiple}×`;
        out.additional = 5000 * r.multiple;
        out.detail.push({ k: 'Normal filing fee (AGM extension)', v: inr(5000) });
        out.detail.push({ k: `Additional fee — ${r.multiple}×`, v: inr(out.additional) });
        break;
      }

      case 'dir3kyc': {
        const scenario = (row.branch && row.branch.kyc) || 'late';
        if (scenario === 'on_time') {
          out.normal = 0; out.detail.push({ k: 'Item VII (i)', v: 'Nil' });
        } else if (scenario === 'update') {
          out.normal = 500; out.detail.push({ k: 'Item VII (iii) — per filing', v: inr(500) });
        } else {
          // Late only after the triennial window closes — a filing on/before 30 June is nil, even if made today
          const late = delay > 0;
          out.normal = late ? 5000 : 0;
          out.detail.push({ k: 'Item VII (ii) — after the timeline', v: late ? inr(5000) : 'Nil — within the triennial window' });
          if (!late) out.detail.push({ k: 'Triennial window', v: 'Open until ' + fmtDate(due.base) });
        }
        out.additional = 0;
        break;
      }

      case 'fixed': {
        out.normal = form.fee || 0;
        if (!form.fee) out.detail.push({ k: 'Filing fee', v: 'Nil' });
        else out.detail.push({ k: 'Flat statutory fee', v: inr(form.fee) });
        break;
      }

      case 'nocost': {
        out.normal = 0;
        out.detail.push({ k: 'Filing fee', v: 'Nil' });
        break;
      }

      case 'nil': {
        // No MCA filing fee and no additional fee — the consequence of delay is a penalty
        out.normal = 0;
        out.additional = 0;
        out.detail.push({ k: 'Filing fee', v: 'Nil' });
        out.detail.push({ k: 'Late fee', v: 'None prescribed' });
        break;
      }

      case 'msg13': {
        // s.125(6): application to RD to dispense with the EGM; Rs 1,000 per month or part thereof
        const months = Math.max(1, Math.ceil(delay / 30));
        out.normal = 1000;
        out.additional = 1000 * months;
        out.detail.push({ k: 'Filing fee — first month', v: inr(1000) });
        out.detail.push({ k: `${months} month(s) of delay × ₹1,000`, v: inr(out.additional) });
        break;
      }

      case 'llpMultiplier': {
        // LLP Annexure A (G.S.R. 109(E), 11.02.2022): the normal fee runs on the partners'
        // total contribution; the additional fee is a multiple of it by delay and LLP size.
        // Forms 8 and 11: beyond 360 days it is 15×/30× plus ₹10/₹20 for every day beyond 360.
        const n = baseNormalFee(form, capital);
        out.normal = n;
        const size = (row.branch && row.branch.llpSize === 'small') ? 'small' : 'other';
        const sizeName = size === 'small' ? 'small LLP' : 'other LLP';
        out.detail.push({ k: 'Normal filing fee (Annexure A — contribution slab)', v: inr(n) });
        if (delay > 360 && form.llpBeyondDaily) {
          const baseMult = size === 'small' ? 15 : 30;
          const perDay = size === 'small' ? 10 : 20;   // ₹10/day small LLP, ₹20/day other LLP
          const daysBeyond = delay - 360;
          out.multipleLabel = `${baseMult}× + ₹${perDay}/day beyond 360`;
          out.additional = n * baseMult + perDay * daysBeyond;
          out.detail.push({ k: `Additional fee — ${baseMult}× (${sizeName}, beyond 360 days)`, v: inr(n * baseMult) });
          out.detail.push({ k: `${daysBeyond} day(s) beyond 360 × ₹${perDay}`, v: inr(perDay * daysBeyond) });
        } else {
          const ladder = (D.LLP_MULTIPLIERS && D.LLP_MULTIPLIERS[size]) || [];
          const stepRow = ladder.find((r) => delay <= r.upTo) || ladder[ladder.length - 1] || { m: 1 };
          const m = stepRow.m;
          out.multipleLabel = `${m}× (${sizeName})`;
          out.additional = n * m;
          out.detail.push({ k: `Additional fee — ${m}× (${sizeName}, ${delay} day(s) late)`, v: inr(out.additional) });
        }
        break;
      }

      default:
        break;
    }

    /* ---- Apply the waiver window on top of the computed additional fee ---- */
    if (inWaiver && out.additional > 0) {
      out.waived = out.additional;
      out.waiverLabel = waiver.label;
      out.detail.push({ k: `Waiver — ${waiver.circular}`, v: `− ${inr(out.additional)}` });
      out.additional = 0;
      out.multipleLabel = 'Nil — waived';
    }
    if (pastWaiver) {
      warnings.push(`${waiver.circular} closed the fee-free window on ${fmtDate(waiver.untilDate)}. The additional fee is counted from the original due date, not from the window.`);
    }

    out.total = out.additional + out.normal * out.qty;
    return out;
  }

  function multiplierFor(form, delay, row) {
    if (form.events139_157) {
      if (delay <= 15) return { value: 1, label: '1× (up to 15 days)' };
      if (delay <= 30) return { value: 2, label: '2× (16–30 days)' };
      const r = D.TABLE_B.find((x) => delay <= x.maxDays);
      return { value: r.multiple, label: `${r.multiple}× (Table B)` };
    }
    const r = D.TABLE_B.find((x) => delay <= x.maxDays);
    const higher = row && row.branch && row.branch.repeat === 'yes' && (form.id === 'inc22' || form.id === 'pas3');
    return { value: higher ? r.higher : r.multiple, label: `${higher ? r.higher : r.multiple}× (Table B${higher ? ' — higher column, Note 1' : ''})` };
  }

  function baseNormalFee(form, capital) {
    if (form.cat === 'fixed') return form.fee || 0;
    if (form.cat === 'nocost' || form.cat === 'nil') return 0;
    if (form.cat === 'inc22A') return 10000;
    if (form.cat === 'agmDelay') return form.baseFee || 5000;
    if (form.cat === 'llpMultiplier' || form.cat === 'llp') return llpNormalFee(capital);
    if (form.cat === 'msg13') return 1000;
    if (form.cat === 'dir3kyc') return 0;
    return normalFee(capital);
  }

  /* ------------------------------------------------------- waivers ------- */
  // A waiver circular removes the additional fee for filings made on or before its outer date.
  // It does NOT reset the due date: a filing after the window pays from the original due date.
  function waiverFor(form, ctx) {
    if (!D.WAIVERS || !D.WAIVERS.length) return null;
    for (const w of D.WAIVERS) {
      if (w.fy !== ctx.assessmentYear) continue;
      if (!w.forms.includes(form.id)) continue;
      const until = mk(w.until.year, w.until.month - 1, w.until.day);
      return { ...w, untilDate: until };
    }
    return null;
  }

  /* ---------------------------------------------------- whole portfolio --- */
  /**
   * @param rows      [{ id, formId, qty, branch }]
   * @param ctx       company context
   * @param dueDates  manual due dates by row id
   */
  function computeAll(rows, ctx, manualDueById) {
    const results = [];
    for (const row of rows) {
      const form = D.FORMS.find((f) => f.id === (row.formId || row.id));
      if (!form) continue;
      const ctx2 = Object.assign({}, ctx, { manualDue: manualDueById ? manualDueById[row.id] : null });
      // Auto-branch defaults for the "auditor appointment" basis
      if (form.due.base === 'auditor_appointment' && !ctx2.auditorMeeting) ctx2.auditorMeeting = ctx2.eventDate;
      results.push(computeForm(form, Object.assign({ qty: row.qty || 1 }, row), ctx2));
    }
    return results;
  }

  function totals(results) {
    let normal = 0, additional = 0, total = 0, late = 0;
    for (const r of results) {
      normal += (r.normal || 0) * (r.qty || 1);
      additional += (r.additional || 0) * (r.qty || 1);
      total += r.total || 0;
      if (r.status === 'late') late++;
    }
    return { normal, additional, total, late, count: results.length };
  }

  /* ------------------------------------------------- schedule utilities -- */
  function advanceTaxDates(fyStart, threeInstalmentsOnly) {
    const set = threeInstalmentsOnly ? D.ADVANCE_TAX.section234c : D.ADVANCE_TAX.non234c;
    return set.map((s) => {
      const y = s.nextYear ? fyStart + 1 : fyStart;
      return { ...s, date: mk(y, s.month - 1, s.day) };
    });
  }

  function agmWindow(fyStart) {
    // s.96(1): first AGM within 9 months of the close of the FY
    const fyEnd = mk(fyStart + 1, 2, 31);
    const first = addDays(fyEnd, 0);
    const nine = mk(fyStart + 1, 11, 31); // 31 December
    const fifteen = mk(fyStart + 1, 11, 31);
    // Compute properly: gap from 31 Mar to 31 Dec is 9 months
    const m9 = addMonthsToEnd(fyEnd, 9);
    const m6 = addMonthsToEnd(fyEnd, 6);
    return { fyEnd, firstAgm: m9, secondAgm: m6 };
  }

  return {
    mk, daysBetween, addDays, addMonthsToEnd, fmtDate, toISO, parseISO,
    inr, inrCompact, normalFee, normalFeeSlabLabel, llpNormalFee, llpSlabLabel, tableBRow,
    resolveDue, computeForm, computeAll, totals, waiverFor,
    advanceTaxDates, agmWindow,
  };
})();

if (typeof window !== 'undefined') window.MCA_ENGINE = MCA_ENGINE;
if (typeof module !== 'undefined') module.exports = MCA_ENGINE;

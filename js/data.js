/* =============================================================================
   MCA Fee & Penalty Calculator — Data layer
   -----------------------------------------------------------------------------
   Every statutory number used by the engine lives here, with its source.
   Primary statutes:
     · Companies Act, 2013 — s.92, s.96, s.137, s.139, s.157, s.403, s.405
     · Companies (Registration Offices and Fees) Rules, 2014 — Rule 12, Annexure:
         Table A (normal filing fee, substituted w.e.f. 26-01-2018)
         Table B (additional fee on delay, substituted w.e.f. 01-07-2022 by the
                  Companies (Registration Offices and Fees) (Amendment) Rules, 2022,
                  G.S.R. 12(E) dated 11-01-2022)
         Item VII — DIR-3 KYC Web fee (substituted by the Amendment Rules, 2026,
                  G.S.R. 300(E) dated 21-04-2026)
     · Companies (Appointment and Qualification of Directors) Rules, 2014 —
         Rule 12A (triennial DIN KYC, G.S.R. 943(E) dated 31-12-2025, w.e.f. 31-03-2026)
     · Companies (Management and Administration) Rules, 2014 — Rule 12 (MGT-7/7A),
         Rule 16 (DPT-3), Rule 18 (AGM)
     · Companies (Meetings of Board and its Powers) Rules, 2014 — Rule 15 (MSME-1)
     · Companies (Corporate Social Responsibility Policy) Rules, 2014 — Rule 12 (CSR-2)
     · Companies (Removal of Names of Companies from the Register) Rules, 2016 — Rule 3
     · LLP Act, 2008 + LLP Rules, 2009 (Forms 8 and 11, late-fee table)
     · MCA General Circulars on the Companies Compliance Facilitation Scheme, 2026
       (01/2026 dated 24-02-2026, 03/2026 dated 08-07-2026, 04/2026 dated 31-08-2026)
   ============================================================================= */

const DATA = (() => {
  'use strict';

  /* ---------------------------------------------------------------------------
     1. Table A — normal filing fee (Annexure, Item 5) — substituted 2018
     --------------------------------------------------------------------------- */
  const NORMAL_FEE_SLABS = [
    { upTo: 100000, fee: 200 },          // nominal capital less than ₹1,00,000
    { upTo: 500000, fee: 300 },          // ₹1,00,000 – ₹4,99,999
    { upTo: 2500000, fee: 400 },         // ₹5,00,000 – ₹24,99,999
    { upTo: 10000000, fee: 500 },        // ₹25,00,000 – ₹99,99,999
    { upTo: Infinity, fee: 600 },        // ₹1 crore and above
  ];

  /* LLP Annexure A (G.S.R. 109(E), 11.02.2022) — normal filing fee by total contribution */
  const LLP_FEE_SLABS = [
    { upTo: 100000, fee: 50 },
    { upTo: 500000, fee: 100 },
    { upTo: 1000000, fee: 150 },
    { upTo: 2500000, fee: 200 },
    { upTo: 10000000, fee: 400 },
    { upTo: Infinity, fee: 600 },
  ];

  /* ---------------------------------------------------------------------------
     2. Table B — additional fee on delay (Rule 12, Annexure, Item B)
        Rows 1 and 2 are the s.139 / s.157 special rows (see engine.js).
        NOTE: Table B expressly does NOT apply to forms under s.92 or s.137 — those
        are governed by Clause D of the same Annexure, which charges a FLAT
        ₹100 per day of delay (no multiples, no ceiling).
     --------------------------------------------------------------------------- */
  const TABLE_B = [
    { maxDays: 30, multiple: 2, higher: 3 },
    { maxDays: 60, multiple: 4, higher: 6 },
    { maxDays: 90, multiple: 6, higher: 9 },
    { maxDays: 180, multiple: 10, higher: 15 },
    { maxDays: Infinity, multiple: 12, higher: 18 },
  ];

  const FLAT_PER_DAY = 100; // Annexure, Clause D — s.92 and s.137 forms

  /* ---------------------------------------------------------------------------
     3. Fee-lookup categories
        ordinary     — Table A normal fee, Table B additional fee
        inc22A       — ₹10,000 fixed fee, Table B additional fee
        events139_157— Table A normal fee; Table B sub-item 2: up to 15 days one
                       time; more than 15 days up to 30 days two times; beyond, Table B
        agmDelay     — ₹5,000 normal fee, Table B additional fee
        dir3kyc      — Item VII: nil / ₹5,000 / ₹500
        fixed        — flat fee for the form (fee field)
        msg13        — Section 125(6): ₹1,000 per month or part thereof
        llpMultiplier— LLP Annexure A (G.S.R. 109(E), 11.02.2022): contribution-slab
                       normal fee × ladder by delay and LLP size
        nil          — no MCA fee and no late fee (penalty only)
        nocost       — no MCA fee
     --------------------------------------------------------------------------- */
  const CATEGORIES = {
    ordinary: 'Table A normal fee + Table B additional fee',
    daily: 'Table A normal fee + ₹100 per day of delay (Annexure, Clause D)',
    charges: 'Table A normal fee + 3×/6× additional fee; ad valorem only beyond 30 days (Clause E)',
    inc22A: '₹10,000 flat in the delayed case',
    events139_157: 'Table A normal fee + 1× (to 15 days), 2× (16–30 days), then Table B 4×/6×/10×/12×',
    agmDelay: '₹5,000 + Table B additional fee',
    dir3kyc: 'Item VII — nil / ₹5,000 / ₹500',
    fixed: 'Flat statutory fee',
    msg13: '₹1,000 per month of delay',
    llpMultiplier: 'LLP Annexure A — contribution-slab normal fee × 1 to 50, by delay and LLP size',
    nil: 'Nil MCA fee — penalty exposure only',
    nocost: 'No MCA filing fee',
  };

  /* ---------------------------------------------------------------------------
     4. Due-date bases — the event a form is tied to
     --------------------------------------------------------------------------- */
  const BASES = [
    { id: 'registration', label: 'Date of incorporation / registration' },
    { id: 'agm', label: 'Date of AGM (actual)' },
    { id: 'agm_default', label: 'Statutory AGM date (derived from FY, bye-law s.96)' },
    { id: 'event', label: 'Date of the event / board or special resolution' },
    { id: 'kmp_event', label: 'Event requiring Board approval (Rule 15, MSME-1)' },
    { id: 'auditor_appointment', label: 'Date of auditor appointment' },
    { id: 'first_auditor', label: 'First auditor (s.139(6) / s.139(7) timelines)' },
    { id: 'fy', label: 'Financial year (year-end derived due date)' },
    { id: 'calendar', label: 'Fixed calendar date' },
    { id: 'manual', label: 'Enter the due date myself' },
  ];

  /* ---------------------------------------------------------------------------
     5. Rule-branch options (rendered as selects per form)
     --------------------------------------------------------------------------- */
  const BRANCHES = {
    agmMode: {
      label: 'AGM basis',
      options: [
        { id: 'holding', label: 'Company must hold an AGM' },
        { id: 'first', label: 'First AGM (not required in first year of incorporation)' },
        { id: 'opc', label: 'OPC / small company (AGM not required — s.96(1) proviso)' },
        { id: 'no_such', label: 'No AGM held although required', when: ['aoc4', 'aoc5', 'mgt7', 'csr2'] },
      ],
    },
    auditorKind: {
      label: 'Auditor scenario',
      options: [
        { id: 'board_30', label: 'First auditor by Board (within 30 days of incorporation — s.139(6))' },
        { id: 'members_90', label: 'First auditor by members at EGM (Board failed — within 90 days)' },
        { id: 'govt_cag_60', label: 'Government company — CAG appoints first auditor (60 days)' },
        { id: 'govt_board_30', label: 'Government company — Board appoints (30 days after CAG default)' },
        { id: 'govt_members_60', label: 'Government company — members at EGM (60 days, CAG/Board default)' },
      ],
      hidden: true,
    },
  };

  /* ---------------------------------------------------------------------------
     6. FORM CATALOGUE
        Each entry:
          due       {base, add:{months|days|years, toEndOf}}  or a function
          rule      short rule reference shown in the ledger
          note      helper text under the row
          group     ledger grouping label
     --------------------------------------------------------------------------- */
  const FORMS = [
    /* ---------------------------- Annual filings -------------------- */
    {
      id: 'aoc4', group: 'Annual filings', name: 'AOC-4',
      title: 'Financial statements (s.137)',
      cat: 'daily', normalFeeItem: '5',
      due: { base: 'agm', rule: 'section', add: { days: 30 } },
      rule: 's.137(1) — 30 days from AGM',
      note: 'Meant for companies that have held their AGM on the fresh/filed basis.',
      qtyLabel: 'Financial statements', defaults: { qty: 1 },
    },
    {
      id: 'aoc4xbrl', group: 'Annual filings', name: 'AOC-4 XBRL',
      title: 'Financial statements in XBRL (s.137)',
      cat: 'daily', normalFeeItem: '5',
      due: { base: 'agm', rule: 'section', add: { days: 30 } },
      rule: 's.137(1) — 30 days from AGM',
      note: 'Filing is in addition to AOC-4.',
      defaults: { qty: 1 },
    },
    {
      id: 'aoc4cfs', group: 'Annual filings', name: 'AOC-4 CFS',
      title: 'Consolidated financial statements (s.137(3))',
      cat: 'daily', normalFeeItem: '5',
      due: { base: 'agm', rule: 'section', add: { days: 30 } },
      rule: 's.137(3) — 30 days from AGM',
      defaults: { qty: 1 },
    },
    {
      id: 'aoc4cfsnbfc', group: 'Annual filings', name: 'AOC-4 CFS NBFC (Ind AS)',
      title: 'Consolidated Ind AS statements for NBFCs',
      cat: 'daily', normalFeeItem: '5',
      due: { base: 'agm', rule: 'section', add: { days: 30 } },
      rule: 's.137(3) — 30 days from AGM',
      defaults: { qty: 1 },
    },
    {
      id: 'aoc4nbfc', group: 'Annual filings', name: 'AOC-4 NBFC (Ind AS)',
      title: 'Ind AS financial statements for NBFCs',
      cat: 'daily', normalFeeItem: '5',
      due: { base: 'agm', rule: 'section', add: { days: 30 } },
      rule: 's.137(1) — 30 days from AGM',
      defaults: { qty: 1 },
    },
    {
      id: 'mgt7', group: 'Annual filings', name: 'MGT-7',
      title: 'Annual return (s.92)',
      cat: 'daily', normalFeeItem: '5',
      due: { base: 'agm', rule: 'section', add: { days: 60 } },
      rule: 's.92(4) — 60 days from AGM',
      defaults: { qty: 1 },
    },
    {
      id: 'mgt7a', group: 'Annual filings', name: 'MGT-7A',
      title: 'Abridged annual return — OPC / small company',
      cat: 'daily', normalFeeItem: '5',
      due: { base: 'agm', rule: 'section', add: { days: 60 } },
      rule: 's.92(4) — 60 days from AGM',
      defaults: { qty: 1 },
    },
    {
      id: 'csr2', group: 'Annual filings', name: 'CSR-2',
      title: 'CSR report (Rule 12(1B), Companies (Accounts) Rules, 2014)',
      cat: 'daily', normalFeeItem: '5',
      // From FY 2024-25 onward CSR-2 is a linked addendum to AOC-4 on MCA V3: it is due with
      // AOC-4 (30 days from the AGM) and carries the same ₹100 per day additional fee.
      due: { base: 'agm', rule: 'section', add: { days: 30 } },
      rule: 'Rule 12(1B) — addendum to AOC-4, due 30 days from the AGM',
      note: 'Filed as a linked addendum to AOC-4 from FY 2024-25 onward. Earlier years had separately notified deadlines (e.g. 30 June 2025 for FY 2023-24).',
      defaults: { qty: 1 },
    },
    {
      id: 'adt1', group: 'Annual filings', name: 'ADT-1',
      title: 'Notice of appointment / re-appointment of auditor',
      cat: 'events139_157', normalFeeItem: '5',
      due: { base: 'auditor_appointment', rule: 'meeting', add: { days: 15 } },
      rule: 's.139(1) proviso — 15 days from the appointing meeting',
      note: 's.139 / s.157 special row applies: up to 15 days late = 1×, 16–30 days = 2×.',
      defaults: { qty: 1 },
    },

    /* ---------------------------- Other annual / statutory ---------------------- */
    {
      id: 'aoc5', group: 'Records', name: 'AOC-5',
      title: 'Books of account at a place other than the registered office (s.128)',
      cat: 'fixed', fee: 0,
      due: { base: 'agm', rule: 'section', add: { days: 30 } },
      rule: 's.128(1) — notice before/at the same time as the financial statements are filed',
      defaults: { qty: 1 },
    },
    {
      id: 'mgt15', group: 'Annual filings', name: 'MGT-15',
      title: 'Report on AGM by chairman (s.121) — listed companies',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'agm', rule: 'section', add: { days: 30 } },
      rule: 's.121(2) — 30 days from AGM',
      defaults: { qty: 1 },
    },
    {
      id: 'dpt3', group: 'Annual filings', name: 'DPT-3',
      title: 'Return of deposits and exempted deposits (Rule 16)',
      cat: 'ordinary', normalFeeItem: '5',
      // Rule 16(3) reads "30 June of the year in which the financial year ends". For a year ending
      // 31 March that literal reading is 30 June of the SAME calendar year. The Registry's working
      // practice is 30 June of the FOLLOWING year, which is also the date DPT-3 has operationally
      // been filed against; that is what a challan shows.
      due: { fixed: { month: 6, day: 30, fy: 'following' } },
      rule: 'Rule 16(3) — 30 June following the end of the FY (MCA practice)',
      note: 'One-time exemption for private companies below the notified thresholds. MCA periodically extends this date by circular — check the latest General Circular for your FY.',
      defaults: { qty: 1 },
    },
    {
      id: 'msme1', group: 'Other annual', name: 'MSME-1',
      title: 'Half-yearly return of outstanding MSME dues (S.O. 368(E), 2019)',
      cat: 'nil',
      // Paragraph 3 of the Specified Companies Order, 2019 fixes the dates by calendar:
      // "by 31st October for the period from April to September and by 30th April for the period
      // from October to March". They are fixed dates, not a 30-day window. No MCA fee and no
      // late fee — the consequence of delay is the s.405(4) penalty.
      due: { base: 'fy', rule: 'halfyear' },
      rule: 'Order dated 22.01.2019, para 3 — 31 October (Apr–Sep) and 30 April (Oct–Mar)',
      note: 'No MCA filing fee and no late fee — delay carries the s.405(4) penalty only.',
      halfyearBases: true,
      halfYearDue: { mar: { month: 4, day: 30 }, sep: { month: 10, day: 31 } },
      defaults: { qty: 1 },
    },
    {
      id: 'pas6', group: 'Other annual', name: 'PAS-6',
      title: 'Reconciliation of share capital audit report (demat)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'fy', rule: 'halfyear', add: { days: 60 } },
      rule: 'Rule 9A(8) / Rule 9B(5) — 60 days from the end of each half-year (29 Nov, 30 May)',
      halfyearBases: true,
      defaults: { qty: 1 },
    },
    {
      id: 'ndh3', group: 'Other annual', name: 'NDH-3',
      title: 'Half-yearly return of Nidhi companies (Rule 22)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'fy', rule: 'halfyear', add: { days: 30 } },
      rule: 'Rule 22(1) — 30 days from the end of each half-year',
      halfyearBases: true,
      defaults: { qty: 1 },
    },
    {
      id: 'fc3', group: 'Foreign companies', name: 'FC-3',
      title: 'Annual accounts of a foreign company (s.381)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'fy', rule: 'section', add: { days: 180 } },
      rule: 's.381(1) — 180 days from the close of the financial year',
      defaults: { qty: 1 },
    },
    {
      id: 'fc4', group: 'Foreign companies', name: 'FC-4',
      title: 'Annual return of a foreign company (s.381 / Rule 7)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'fy', rule: 'section', add: { days: 180 } },
      rule: 's.381(1) — 180 days from the close of the financial year',
      defaults: { qty: 1 },
    },

    /* ---------------------------- KYC ---------------------------- */
    {
      id: 'dir3kyc', group: 'KYC', name: 'DIR-3 KYC / DIR-3 KYC Web',
      title: 'Director KYC — triennial cycle under Rule 12A',
      cat: 'dir3kyc',
      due: { kycyear: true },
      rule: 'Rule 12A(1) — 30 June following every third FY',
      note: 'Nil within the triennial window; ₹5,000 late or for DIN reactivation; ₹500 for an event-based re-filing.',
      qtyLabel: 'Directors', defaults: { qty: 1, branch: { kyc: 'late' } },
      branches: [
        {
          id: 'kyc', label: 'Filing scenario', options: [
            { id: 'on_time', label: 'On time, regular triennial filing — ₹0' },
            { id: 'late', label: 'After the timeline / DIN reactivation — ₹5,000' },
            { id: 'update', label: 'Re-filing for change of mobile / email / address — ₹500' },
          ],
        },
      ],
    },

    /* ---------------------------- Incorporation & constitution ----------------- */
    {
      id: 'inc20a', group: 'Incorporation', name: 'INC-20A',
      title: 'Declaration of commencement of business (s.10A)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'registration', rule: 'section', add: { days: 180 } },
      rule: 's.10A — 180 days from incorporation',
      note: 'Beyond 180 days the declaration is filed with late fee and a condonation is usually sought.',
      defaults: { qty: 1 },
    },
    {
      id: 'inc22', group: 'Incorporation', name: 'INC-22',
      title: 'Notice of situation of the registered office',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'registration', rule: 'section', add: { days: 30 } },
      rule: 's.12(1) — 30 days from incorporation',
      note: 'Table B Note 1: a second belated INC-22 within 365 days attracts the higher column.',
      defaults: { qty: 1, branch: { repeat: 'no' } },
      branches: [
        {
          id: 'repeat', label: 'Higher additional fee (Table B Note 1)', options: [
            { id: 'no', label: 'First belated INC-22 in the last 365 days' },
            { id: 'yes', label: 'Second or later belated INC-22 within 365 days' },
          ],
        },
      ],
    },
    {
      id: 'inc22a', group: 'Incorporation', name: 'INC-22A (ACTIVE)',
      title: 'Active company tagging identities and verification',
      cat: 'inc22A',
      due: { fixed: { month: 6, day: 30, fy: 'calendar' } },
      rule: 'Rule 25A of the Companies (Incorporation) Rules, 2014 — e-Form ACTIVE',
      note: 'Rule 25A(2): a company filing e-Form ACTIVE after the deadline is marked ACTIVE Compliant on payment of ₹10,000 — flat, with no additional fee on top. Its other filings (SH-7, PAS-3, DIR-12, INC-22, INC-28) stay blocked until it does.',
      defaults: { qty: 1 },
    },
    {
      id: 'sh7', group: 'Capital', name: 'SH-7',
      title: 'Notice of alteration of share capital (s.64)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 's.64(1) — 30 days from the resolution',
      note: 'Filing fee itself is the fee for the altered capital in addition to the normal filing fee.',
      defaults: { qty: 1 },
    },
    {
      id: 'pas3', group: 'Capital', name: 'PAS-3',
      title: 'Return of allotment of securities',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 's.39(4) — 30 days from allotment',
      note: 'Table B Note 1 higher column applies on a repeat belated PAS-3 within 365 days.',
      defaults: { qty: 1, branch: { repeat: 'no' } },
      branches: [
        {
          id: 'repeat', label: 'Higher additional fee (Table B Note 1)', options: [
            { id: 'no', label: 'First belated PAS-3 in the last 365 days' },
            { id: 'yes', label: 'Second or later belated PAS-3 within 365 days' },
          ],
        },
      ],
    },

    /* ---------------------------- Changes ---------------------------- */
    {
      id: 'mgt14', group: 'Changes', name: 'MGT-14',
      title: 'Filing of resolutions and agreements (s.117)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 's.117(1) — 30 days from the resolution',
      defaults: { qty: 1 },
    },
    {
      id: 'dir12', group: 'Changes', name: 'DIR-12',
      title: 'Appointment / cessation of directors and KMP (s.170)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 's.170(2) — 30 days from the appointment / cessation',
      note: 'The 15-day window runs from the date the company learns of a resignation.',
      defaults: { qty: 1 },
    },
    {
      id: 'inc24', group: 'Changes', name: 'INC-24',
      title: 'Application for approval of change of name (s.13)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 's.13(2) — 30 days from the special resolution',
      defaults: { qty: 1 },
    },
    {
      id: 'inc27', group: 'Changes', name: 'INC-27',
      title: 'Conversion of a public company into a private company',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 's.14 / s.18 — 30 days from the Tribunal or Central Government order',
      defaults: { qty: 1 },
    },
    {
      id: 'inc28', group: 'Changes', name: 'INC-28',
      title: 'Notice of order of court / Tribunal / competent authority',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 'Rule 30 of the Companies (Incorporation) Rules, 2014 — 30 days from the order',
      defaults: { qty: 1 },
    },
    {
      id: 'inc6', group: 'Changes', name: 'INC-6',
      title: 'Application for conversion (OPC / private company)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 'Company-specific — 30 days from the resolution',
      defaults: { qty: 1 },
    },
    {
      id: 'inc4', group: 'Changes', name: 'INC-4',
      title: 'Change in member / nominee of an OPC',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 'Rule 7(4) — 30 days from the change',
      defaults: { qty: 1 },
    },

    /* ---------------------------- RIS / government approvals ------------------- */
    {
      id: 'inc12', group: 'Approvals', name: 'INC-12',
      title: 'Licence under s.8 (charitable company)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'manual', rule: 'none' },
      rule: 'Application form — no statutory due date',
      defaults: { qty: 1 },
    },
    {
      id: 'inc23', group: 'Approvals', name: 'INC-23',
      title: 'Shifting of registered office from one State to another',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'manual', rule: 'none' },
      rule: 'Regional Director application — no statutory due date',
      defaults: { qty: 1 },
    },
    {
      id: 'rd1', group: 'Approvals', name: 'RD-1',
      title: 'Application to the Regional Director',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'manual', rule: 'none' },
      rule: 'Application form — no statutory due date',
      defaults: { qty: 1 },
    },
    {
      id: 'gnl1', group: 'Approvals', name: 'GNL-1',
      title: 'Application to the Registrar (compounding, AGM extension)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'manual', rule: 'none' },
      rule: 'Application form — no statutory due date',
      defaults: { qty: 1 },
    },
    {
      id: 'gnl1_agm', group: 'Approvals', name: 'GNL-1 — AGM extension',
      title: 'Application to extend the period of the AGM by up to 3 months (s.96(1) proviso)',
      cat: 'agmDelay', normalFeeItem: '5',
      due: { base: 'agm_extension', rule: 'section' },
      rule: 's.96(1) proviso — apply before the 9-month window closes',
      note: 'Normal fee ₹5,000, plus the Table B additional fee if the application is late.',
      isApplication: true,
      defaults: { qty: 1 },
    },
    {
      id: 'adt2', group: 'Approvals', name: 'ADT-2',
      title: 'Application for removal of auditor before expiry of term',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'manual', rule: 'none' },
      rule: 'Application form — no statutory due date',
      defaults: { qty: 1 },
    },
    {
      id: 'mgt6', group: 'Declarations', name: 'MGT-6',
      title: 'Declaration of beneficial interest in shares (s.89)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 's.89(1) — 30 days from receipt of the declaration',
      defaults: { qty: 1 },
    },
    {
      id: 'ben2', group: 'Declarations', name: 'BEN-2',
      title: 'Significant beneficial owner return (s.90)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 's.90(2) — 30 days from receipt of the BEN-1 declaration',
      defaults: { qty: 1 },
    },
    {
      id: 'mgt3', group: 'Declarations', name: 'MGT-3',
      title: 'Notice of situation of a foreign register (s.88)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 's.88(4) — 30 days from opening / change of the foreign register',
      defaults: { qty: 1 },
    },
    {
      id: 'gnl2', group: 'Declarations', name: 'GNL-2',
      title: 'Submission of documents with the Registrar',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'manual', rule: 'none' },
      rule: 'No statutory due date — event based',
      defaults: { qty: 1 },
    },
    {
      id: 'gnl3', group: 'Declarations', name: 'GNL-3',
      title: 'Particulars of officers in default',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'manual', rule: 'none' },
      rule: 'No statutory due date',
      defaults: { qty: 1 },
    },

    /* ---------------------------- Closure & dormancy ------------------- */
    {
      id: 'stk2', group: 'Closure', name: 'STK-2',
      title: 'Application for removal of the company name (s.248)',
      cat: 'fixed', fee: 10000,
      due: { base: 'manual', rule: 'none' },
      rule: 'Rule 4(1), Removal of Names Rules, 2016 (G.S.R. 298(E), 17.04.2023, w.e.f. 01.05.2023) — ₹10,000 application fee to C-PACE',
      note: '₹5,000 until 09.05.2019; ₹10,000 since 10.05.2019 (G.S.R. 350(E)) and retained by the 2023 C-PACE amendment.',
      defaults: { qty: 1 },
    },
    {
      id: 'msc1', group: 'Closure', name: 'MSC-1',
      title: 'Application for dormant company status (s.455)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'manual', rule: 'none' },
      rule: 'No statutory due date',
      defaults: { qty: 1 },
    },
    {
      id: 'msc4', group: 'Closure', name: 'MSC-4',
      title: 'Application for active company status',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'manual', rule: 'none' },
      rule: 'No statutory due date',
      defaults: { qty: 1 },
    },
    {
      id: 'msc3', group: 'Closure', name: 'MSC-3',
      title: 'Annual return of a dormant company (s.455)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'agm', rule: 'section', add: { days: 60 } },
      rule: 's.92 read with s.455 — 60 days from the AGM',
      defaults: { qty: 1 },
    },

    /* ---------------------------- Auditor events --------------------- */
    {
      id: 'adt3', group: 'Auditor', name: 'ADT-3',
      title: 'Notice of resignation of auditor (s.140)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 's.140(2) — the auditor files within 30 days of resignation',
      defaults: { qty: 1 },
    },
    {
      id: 'adt4', group: 'Auditor', name: 'ADT-4',
      title: 'Report to the Central Government on fraud (s.143)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'manual', rule: 'none' },
      rule: 'Filed with the Board report (s.143(12))',
      defaults: { qty: 1 },
    },
    {
      id: 'cra2', group: 'Auditor', name: 'CRA-2',
      title: 'Intimation of appointment of cost auditor',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 'Rule 6(3A) — 30 days from the Board resolution',
      defaults: { qty: 1 },
    },
    {
      id: 'cra4', group: 'Auditor', name: 'CRA-4',
      title: 'Cost audit report in XBRL format (Rule 6(6), Cost Records and Audit Rules)',
      cat: 'daily', normalFeeItem: '5',
      due: { base: 'fy', rule: 'section', add: { days: 180 } },
      rule: 'Rule 6(6) — 180 days from the close of the FY',
      note: 'Governed by the ₹100-per-day rate for s.137 documents; General Circular No. 06/2026 removed the additional fee for FY 2025-26 up to 31 Dec 2026.',
      defaults: { qty: 1 },
    },

    /* ---------------------------- ESG ------------------------------- */
    {
      id: 'crl1', group: 'Declarations', name: 'CRL-1',
      title: 'Return on the number of layers of subsidiaries',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'agm', rule: 'section', add: { days: 30 } },
      rule: 'Rule 3(2) of the Companies (Restriction on number of layers) Rules, 2017 — 30 days from the AGM',
      defaults: { qty: 1 },
    },

    /* ---------------------------- IEPF ------------------------------ */
    {
      id: 'iepf1', group: 'IEPF', name: 'IEPF-1',
      title: 'Statement of amounts credited to the Investor Education and Protection Fund',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'fy', rule: 'section', add: { days: 30 } },
      rule: 'Rule 5(8) of the IEPF Rules, 2014 — within 30 days of the end of the FY',
      defaults: { qty: 1 },
    },
    {
      id: 'iepf1a', group: 'IEPF', name: 'IEPF-1A',
      title: 'Statement of amounts credited under the 1956 Act',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'manual', rule: 'none' },
      rule: 'Event based',
      defaults: { qty: 1 },
    },
    {
      id: 'iepf2', group: 'IEPF', name: 'IEPF-2',
      title: 'Statement of unclaimed and unpaid amounts',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'fy', rule: 'section', add: { days: 60 } },
      rule: 'Rule 6(3) of the IEPF Rules, 2014 — within 60 days of the end of the FY',
      defaults: { qty: 1 },
    },
    {
      id: 'iepf4', group: 'IEPF', name: 'IEPF-4',
      title: 'Statement of shares transferred to the IEPF',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'fy', rule: 'section', add: { days: 30 } },
      rule: 'Rule 6(8) of the IEPF Rules, 2014 — within 30 days of the end of the FY',
      defaults: { qty: 1 },
    },
    {
      id: 'iepf5', group: 'IEPF', name: 'IEPF-5',
      title: 'Claim by a shareholder / depositor for refund from the IEPF',
      cat: 'fixed', fee: 0,
      due: { base: 'manual', rule: 'none' },
      rule: 'No filing fee',
      defaults: { qty: 1 },
    },

    /* ---------------------------- Charges --------------------------- */
    {
      id: 'chg1', group: 'Charges', name: 'CHG-1',
      title: 'Creation / modification of a charge (s.77(1))',
      cat: 'charges', normalFeeItem: '5',
      // Annexure, Clause E(b)(B): for charges created or modified on/after 02.11.2018 the additional
      // fee is 3x (up to 30 days) or 6x (31–90 days) PLUS ad valorem on the amount secured.
      // Direct ROC registration is barred beyond 120 days — CHG-8 condonation is required.
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 's.77(1) — 30 days from creation; Clause E window closes at 120 days',
      note: 'Additional fee is 3× (up to 30 days) or 6× (31–90 days) of the normal fee plus ad valorem on the amount secured. Beyond 120 days only CHG-8 before the Regional Director lies.',
      amountLabel: 'Amount secured by the charge',
      defaults: { qty: 1, branch: { charges: 'other' } },
      branches: [
        {
          id: 'charges', label: 'Company class (drives ad valorem)', options: [
            { id: 'small', label: 'Small company / OPC — 0.025% (cap ₹1 lakh), 0.05% (cap ₹2 lakh)' },
            { id: 'other', label: 'Other companies — 0.05% (cap ₹5 lakh), 0.10% (cap ₹10 lakh)' },
          ],
        },
      ],
    },
    {
      id: 'chg4', group: 'Charges', name: 'CHG-4',
      title: 'Satisfaction of a charge (s.82)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 's.82(1) — 30 days from satisfaction',
      defaults: { qty: 1 },
    },
    {
      id: 'chg6', group: 'Charges', name: 'CHG-6',
      title: 'Appointment / cessation of a receiver or manager',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 'Rule 3(3) of the Companies (Registration of Charges) Rules, 2014 — 30 days',
      defaults: { qty: 1 },
    },
    {
      id: 'chg8', group: 'Charges', name: 'CHG-8',      title: 'Condonation of delay / rectification of a charge',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'manual', rule: 'none' },
      rule: 'Application form — no statutory due date',
      defaults: { qty: 1 },
    },
    {
      id: 'chg9', group: 'Charges', name: 'CHG-9',
      title: 'Creation / modification of a charge for debentures',
      cat: 'charges', normalFeeItem: '5',
      // Same Clause E(b)(B) ad valorem regime as CHG-1.
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 's.71(8) read with s.77 — 30 days from creation; Clause E window closes at 120 days',
      amountLabel: 'Amount secured by the debentures',
      defaults: { qty: 1, branch: { charges: 'other' } },
      branches: [
        {
          id: 'charges', label: 'Company class (drives ad valorem)', options: [
            { id: 'small', label: 'Small company / OPC — 0.025% (cap ₹1 lakh), 0.05% (cap ₹2 lakh)' },
            { id: 'other', label: 'Other companies — 0.05% (cap ₹5 lakh), 0.10% (cap ₹10 lakh)' },
          ],
        },
      ],
    },

    /* ---------------------------- Nidhi & MSME ---------------------- */
    {
      id: 'ndh1', group: 'Nidhi', name: 'NDH-1',
      title: 'Return of statutory compliances of Nidhi companies (Rule 21)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'fy', rule: 'section', add: { days: 90 } },
      rule: 'Rule 21(1) — 90 days from the end of the financial year',
      defaults: { qty: 1 },
    },
    {
      id: 'ndh2', group: 'Nidhi', name: 'NDH-2',
      title: 'Application to the Regional Director by Nidhi companies (Rule 23A)',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'manual', rule: 'none' },
      rule: 'No statutory due date',
      defaults: { qty: 1 },
    },

    /* ---------------------------- LLP ------------------------------- */
    /* Annexure A, LLP Rules 2009 (G.S.R. 109(E), 11.02.2022, w.e.f. 01.04.2022):
       normal fee runs on the partners' total contribution; the additional fee is a
       multiple of that normal fee by delay and LLP size (small / other). For Forms 8
       and 11 the beyond-360-day band is 15×/30× plus ₹10/₹20 for every day beyond 360. */
    {
      id: 'llp8', group: 'LLP', name: 'LLP Form 8',
      title: 'Statement of accounts and solvency (Rule 24)',
      cat: 'llpMultiplier', llpBeyondDaily: true,
      due: { fixed: { month: 10, day: 30, fy: 'following' } },
      rule: 'Rule 24(1) — 30 October following the end of the FY',
      note: 'Annexure A (G.S.R. 109(E)): normal fee by contribution slab; additional fee is a multiple of it — small LLP 1× to 15×, other LLP 1× to 30× up to 360 days, then 15×/30× plus ₹10/₹20 for every day beyond 360.',
      detailStyle: 'llp',
      branches: [
        {
          id: 'llpSize', label: 'LLP category (Annexure A)', options: [
            { id: 'other', label: 'Other LLP — 1× to 30× + ₹20/day beyond 360' },
            { id: 'small', label: 'Small LLP — 1× to 15× + ₹10/day beyond 360 (contribution ≤ ₹25 lakh, turnover ≤ ₹40 lakh)' },
          ],
        },
      ],
      defaults: { qty: 1, branch: { llpSize: 'other' } },
    },
    {
      id: 'llp11', group: 'LLP', name: 'LLP Form 11',
      title: 'Annual return of an LLP (Rule 25)',
      cat: 'llpMultiplier', llpBeyondDaily: true,
      due: { fixed: { month: 5, day: 30, fy: 'following' } },
      rule: 'Rule 25(1) — 30 May following the end of the FY',
      note: 'Annexure A (G.S.R. 109(E)): normal fee by contribution slab; additional fee is a multiple of it — small LLP 1× to 15×, other LLP 1× to 30× up to 360 days, then 15×/30× plus ₹10/₹20 for every day beyond 360.',
      detailStyle: 'llp',
      branches: [
        {
          id: 'llpSize', label: 'LLP category (Annexure A)', options: [
            { id: 'other', label: 'Other LLP — 1× to 30× + ₹20/day beyond 360' },
            { id: 'small', label: 'Small LLP — 1× to 15× + ₹10/day beyond 360 (contribution ≤ ₹25 lakh, turnover ≤ ₹40 lakh)' },
          ],
        },
      ],
      defaults: { qty: 1, branch: { llpSize: 'other' } },
    },
    {
      id: 'llp3', group: 'LLP', name: 'LLP Form 3',
      title: 'LLP agreement / changes thereto (Rule 21)',
      cat: 'llpMultiplier', normalFeeItem: 'llp',
      due: { base: 'event', rule: 'section', add: { days: 30 } },
      rule: 'Rule 21 — within 30 days of incorporation / change',
      note: 'Annexure A, LLP Rules 2009 (G.S.R. 109(E), 11.02.2022): normal fee by contribution slab; additional fee is a multiple of the normal fee — small LLP 1× to 25×, other LLP 1× to 50× (beyond 360 days: flat 25×/50×).',
      branches: [
        {
          id: 'llpSize', label: 'LLP category (Annexure A)', options: [
            { id: 'other', label: 'Other LLP — 1× to 50× the normal fee' },
            { id: 'small', label: 'Small LLP — 1× to 25× (contribution ≤ ₹25 lakh, turnover ≤ ₹40 lakh)' },
          ],
        },
      ],
      defaults: { qty: 1, branch: { llpSize: 'other' } },
    },

    /* ---------------------------- No-cost acknowledgements ---------- */
    {
      id: 'dir3c', group: 'Declarations', name: 'DIR-3C',
      title: 'Intimation of DIN by the company',
      cat: 'nocost', fee: 0,
      due: { base: 'manual', rule: 'none' },
      rule: 'Rule 12(6A) of the Companies (Appointment and Qualification of Directors) Rules, 2014',
      defaults: { qty: 1 },
    },
    {
      id: 'mgt1', group: 'Declarations', name: 'MGT-1',
      title: 'Consent of the Regional Director for a foreign register',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'manual', rule: 'none' },
      rule: 'Application form',
      defaults: { qty: 1 },
    },
    {
      id: 'run', group: 'Incorporation', name: 'RUN',
      title: 'Reservation of a name for an existing company',
      cat: 'fixed', fee: 1000,
      due: { base: 'manual', rule: 'none' },
      rule: 'Rule 9(A) — ₹1,000 per application',
      defaults: { qty: 1 },
    },
    {
      id: 'runllp', group: 'LLP', name: 'RUN-LLP',
      title: 'Reservation of a name for an LLP',
      cat: 'fixed', fee: 200,
      due: { base: 'manual', rule: 'none' },
      rule: 'Rule 18(5) of the LLP Rules, 2009 — ₹200',
      defaults: { qty: 1 },
    },
    {
      id: 'gnl4', group: 'Declarations', name: 'GNL-4',
      title: 'Addendum for rectification of defects (no fee)',
      cat: 'nocost', fee: 0,
      due: { base: 'manual', rule: 'none' },
      rule: 'No filing fee',
      defaults: { qty: 1 },
    },
    {
      id: 'msg13', group: 'Declarations', name: 'MSG-13',
      title: 'Application to the Regional Director to dispense with an EGM (s.125(6))',
      cat: 'msg13',
      due: { base: 'fy', rule: 'section', add: { days: 120 } },
      rule: 's.125(6) — 60 days before the EGM month; ₹1,000 per month or part thereof',
      defaults: { qty: 1 },
    },
    {
      id: 'other', group: 'Other', name: 'Other / custom form',
      title: 'Any form with your own due date',
      cat: 'ordinary', normalFeeItem: '5',
      due: { base: 'manual', rule: 'none' },
      rule: 'Custom',
      defaults: { qty: 1 },
    },
  ];

  /* LLP Annexure A additional-fee ladder (G.S.R. 109(E), 11.02.2022) — event-based forms */
  const LLP_MULTIPLIERS = {
    small: [
      { upTo: 15, m: 1 }, { upTo: 30, m: 2 }, { upTo: 60, m: 4 }, { upTo: 90, m: 6 },
      { upTo: 180, m: 10 }, { upTo: 360, m: 15 }, { upTo: Infinity, m: 25 },
    ],
    other: [
      { upTo: 15, m: 1 }, { upTo: 30, m: 4 }, { upTo: 60, m: 8 }, { upTo: 90, m: 12 },
      { upTo: 180, m: 20 }, { upTo: 360, m: 30 }, { upTo: Infinity, m: 50 },
    ],
  };

  /* ---------------------------------------------------------------------------
     7. Financial-year helpers
     --------------------------------------------------------------------------- */
  function fyOf(date) {
    if (!date) return null;
    const y = date.getFullYear();
    const start = date.getMonth() >= 3 ? y : y - 1; // April = 3
    return { start, end: start + 1 };
  }
  function fyLabel(fy) { return fy ? `${fy.start}-${String(fy.end).slice(2)}` : ''; }

  /* ---------------------------------------------------------------------------
     8. Advance-tax instalment schedule — Schedule II, Income-tax Act 1961
        Agenda only; the calculator does not charge interest — it points to 234B/234C.
     --------------------------------------------------------------------------- */
  const ADVANCE_TAX = {
    non234c: [
      { label: '1st instalment', month: 6, day: 15, pct: 15 },
      { label: '2nd instalment', month: 9, day: 15, pct: 45 },
      { label: '3rd instalment', month: 12, day: 15, pct: 75 },
      { label: '4th instalment', month: 3, day: 15, pct: 100, nextYear: true },
    ],
    section234c: [
      { label: '1st instalment', month: 6, day: 15, pct: 15 },
      { label: '2nd instalment', month: 9, day: 15, pct: 45 },
      { label: '3rd instalment', month: 12, day: 15, pct: 75 },
    ],
  };

  /* ---------------------------------------------------------------------------
     9. Additional-fee waiver windows (MCA General Circulars)
        A waiver window does NOT reset the due date. Inside the window the additional
        fee is NIL; outside it, the fee is counted from the ORIGINAL statutory due date.
     --------------------------------------------------------------------------- */
  const WAIVERS = [
    {
      id: 'gc05-2026-aoc4',
      circular: 'General Circular No. 05/2026 dated 24 October 2026',
      fy: 2025,
      forms: ['aoc4', 'aoc4xbrl', 'aoc4cfs', 'aoc4cfsnbfc', 'aoc4nbfc'],
      until: { year: 2026, month: 12, day: 31 },
      label: 'AOC-4 family for FY 2025-26 — no additional fee up to 31 Dec 2026',
      url: 'https://www.caalley.com/mca26/circular-no-5-20261024.pdf',
    },
    {
      id: 'gc05-2026-mgt7',
      circular: 'General Circular No. 05/2026 dated 24 October 2026',
      fy: 2025,
      forms: ['mgt7', 'mgt7a'],
      until: { year: 2027, month: 1, day: 31 },
      label: 'MGT-7 / MGT-7A for FY 2025-26 — no additional fee up to 31 Jan 2027',
      url: 'https://www.caalley.com/mca26/circular-no-5-20261024.pdf',
    },
    {
      id: 'gc06-2026-cra4',
      circular: 'General Circular No. 06/2026 dated 27 October 2026',
      fy: 2025,
      forms: ['cra4'],
      until: { year: 2026, month: 12, day: 31 },
      label: 'CRA-4 (Cost Audit Report) for FY 2025-26 — no additional fee up to 31 Dec 2026',
      url: 'https://ca2013.com/wp-content/uploads/2026/10/MCA-Circular-dated-27.10.2026.pdf',
    },
  ];

  /* ---------------------------------------------------------------------------
     9a. Civil-penalty exposure (Companies Act, 2013) — NOT part of the filing-fee
         challan. These penalties are imposed by the ROC through adjudication under
         s.454 and are surfaced as row warnings only. Figures as amended by the
         Companies (Amendment) Act, 2020, w.e.f. 21.12.2020.
     --------------------------------------------------------------------------- */
  const ADJ_PENALTY = {
    aoc4: 'Late filing also carries a civil penalty under s.137(3): ₹10,000 plus ₹100 a day of continuing default — max ₹2 lakh on the company, and the same on the MD/CFO or the directors made responsible (max ₹50,000 each). The ROC imposes it through adjudication under s.454, outside this challan, and a fee waiver covers the additional fee only — not this penalty. Three consecutive years of non-filing also disqualifies directors under s.164(2).',
    mgt7: 'Late filing also carries a civil penalty under s.92(5): ₹10,000 plus ₹100 a day of continuing default — max ₹2 lakh on the company, and the same on every officer in default (max ₹50,000 each). The ROC imposes it through adjudication under s.454, outside this challan, and a fee waiver covers the additional fee only — not this penalty. Three consecutive years of non-filing also disqualifies directors under s.164(2).',
    inc20a: 'Filing outside the 180-day window also carries a civil penalty under s.10A(2): ₹50,000 on the company and ₹1,000 a day on every officer in default (max ₹1 lakh each), imposed through adjudication under s.454 — outside this challan. Until filed, the company cannot lawfully commence business or borrow.',
    msme1: 'No fee or late fee applies to MSME-1 — the consequence of missing the date is a civil penalty under s.405(4): ₹20,000 plus ₹1,000 a day of continuing default, capped at ₹3 lakh, on the company and on every officer in default, imposed through adjudication under s.454.',
  };
  ADJ_PENALTY.aoc4xbrl = ADJ_PENALTY.aoc4;
  ADJ_PENALTY.aoc4cfs = ADJ_PENALTY.aoc4;
  ADJ_PENALTY.aoc4cfsnbfc = ADJ_PENALTY.aoc4;
  ADJ_PENALTY.aoc4nbfc = ADJ_PENALTY.aoc4;
  ADJ_PENALTY.mgt7a = ADJ_PENALTY.mgt7;

  /* ---------------------------------------------------------------------------
     9b. Compliance checklists — what is due at incorporation, and annually.
         First AGM is held within 9 months of the close of the first FY (s.96(1)):
         31 December for a 31 March year-end, not 30 September.
     --------------------------------------------------------------------------- */
  const COMPLIANCE = {
    company: {
      inc: ['inc22', 'inc20a', 'adt1'],       // adt1 here = first auditor (s.139(6))
      annual: ['aoc4', 'mgt7', 'adt1', 'dpt3'],
      periodic: ['dir3kyc'],
      incLabel: 'INC-22 · INC-20A · ADT-1 (first auditor)',
      incHint: 'INC-22 within 30 days of incorporation (s.12(1)) · INC-20A within 180 days (s.10A) · ADT-1 within 15 days of the Board appointing the first auditor (s.139(6)).',
      annualLabel: 'AOC-4 · MGT-7 · ADT-1 · DPT-3 · DIR-3 KYC',
      annualHint: 'First AGM: within 9 months of the close of the first FY (s.96(1)) — by 31 December. Filed after it: AOC-4 (30 days from the AGM) · MGT-7 (60 days) · ADT-1 (15 days) · DPT-3 (30 June following) · DIR-3 KYC (every third FY).',
    },
    llp: {
      inc: ['llp3'],
      annual: ['llp8', 'llp11'],
      periodic: [],
      incLabel: 'LLP Form 3 (LLP agreement)',
      incHint: 'Form 3 within 30 days of incorporation (Rule 21, LLP Rules 2009).',
      annualLabel: 'Form 8 · Form 11',
      annualHint: 'Form 8 (statement of accounts and solvency) by 30 October following the FY (Rule 24) · Form 11 (annual return) by 30 May following the FY (Rule 25).',
    },
  };

  /* ---------------------------------------------------------------------------
     10. Statutory notes for the "how it is computed" panel
     --------------------------------------------------------------------------- */
  const NOTES = {
    tableB: [
      'Up to 15 days (s.139 / s.157 only) — one time the normal fee',
      'More than 15 and up to 30 days (s.139 / s.157); up to 30 days for all other forms — 2×',
      'More than 30 and up to 60 days — 4×',
      'More than 60 and up to 90 days — 6×',
      'More than 90 and up to 180 days — 10×',
      'Beyond 180 days — 12×',
    ],
    higher: ['2× → 3×', '4× → 6×', '6× → 9×', '10× → 15×', '12× → 18×'],
    daily: 'Forms under s.92 and s.137 (AOC-4 family, MGT-7, MGT-7A) do not use Table B. Annexure Clause D charges a flat ₹100 per day of delay, with no ceiling.',
    charges: 'Charges created or modified on or after 02.11.2018 fall under Annexure Clause E: 3× (small company / OPC) or 6× (others) up to 30 days, and 3×/6× plus ad valorem from 31 to 90 days. Beyond 120 days only CHG-8 condonation lies.',
    inc22A: 'Rule 25A(2): INC-22A carries a flat ₹10,000 fee in the delayed case — no additional fee on top.',
    stk2: 'Rule 4(1), Removal of Names Rules 2016: STK-2 carries a flat ₹10,000 application fee (since 10.05.2019).',
    llp: 'LLP late fee follows Annexure A (G.S.R. 109(E)): a multiple of the contribution-slab normal fee by delay and LLP size. Forms 8/11 beyond 360 days: 15×/30× plus ₹10/₹20 a day; other LLP forms: flat 25×/50×.',
    dir3kyc: 'Item VII (as substituted in 2026): nil within the triennial window, ₹5,000 after it or for DIN reactivation, ₹500 for an event-based re-filing.',
    waiver: 'A waiver circular does not move the due date. Filing inside the window: no additional fee. Filing after it: the additional fee is counted from the original statutory due date.',
  };

  return {
    NORMAL_FEE_SLABS, LLP_FEE_SLABS, TABLE_B, CATEGORIES, BASES, BRANCHES, FORMS, ADVANCE_TAX, NOTES,
    FLAT_PER_DAY, WAIVERS, ADJ_PENALTY, COMPLIANCE, LLP_MULTIPLIERS,
    fyOf, fyLabel,
  };
})();

if (typeof window !== 'undefined') window.DATA = DATA;
if (typeof module !== 'undefined') module.exports = DATA;

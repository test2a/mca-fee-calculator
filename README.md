# MCA Fee & Penalty Calculator

A single-page, dependency-free ROC/MCA fee calculator built from the **Companies (Registration Offices and Fees) Rules, 2014**, the **Companies Act, 2013** and the MCA's 2026 fee-waiver circulars. It computes the normal filing fee, the additional fee on delay, the DIN KYC item fee and the LLP day-wise late fee for any combination of forms, dates and capital — in the browser, with no build step and no server.

## Run it

Open `index.html` directly in a browser (works over `file://`), or serve the folder:

```bash
python3 -m http.server 8000
# → http://localhost:8000
```

## What it does

- **Entity & capital** — private/public, OPC, small company or company without share capital, plus the nominal share capital (formatted as you type).
- **Plan date** — pick the intended filing/challan date; every due date and delay is recomputed against it.
- **Pending forms ledger** — 72 forms (searchable) or a preset (annual set, DIR-3 KYC, incorporation, adjudication risk). Each row shows the due date, delay and the exact challan, and expands to the fee build-up, its rule reference and per-form controls.
- **Per-form controls** — event dates, half-year for MSME-1/PAS-6/NDH-3, the Table B higher column for repeat INC-22/PAS-3, KYC scenario, the amount secured for CHG-1/CHG-9, and quantity.
- **Waiver windows** — MCA General Circulars 05/2026 (AOC-4 family to 31 Dec 2026, MGT-7/7A to 31 Jan 2027 for FY 2025-26) and 06/2026 (CRA-4 to 31 Dec 2026) remove the additional fee inside the window. After it, the fee runs from the original due date.
- **Civil-penalty warnings** — where a late filing can attract a civil penalty (s.92(5), s.137(3), s.10A(2)), the row carries a warning. The penalty is adjudicated separately by the ROC under s.454 and is never added to the challan.
- **Compliance history & backlog** — once a date of incorporation is set and the review year is that year or later, the tool asks whether filings from incorporation up to the review year were made. **No — behind** loads every form pending from the incorporation year through the review year (INC-20A, INC-22 in year one; AOC-4, MGT-7, ADT-1, DPT-3 in each year; one DIR-3 KYC row), each resolved against its own financial year. **Yes — filed** shows just the review year's pending set. Half-yearly forms (MSME-1, PAS-6) are company-specific and added from the search.
- **Results** — total challan, split of normal vs additional fee, the forms carrying the most delay cost, the fee if you file 7/15/30/60/90 days later, and a compliance agenda.
- **Export & persistence** — copy a plain-text summary or download a CSV; state is saved to `localStorage`. Dark mode follows the OS by default.

## Fee regimes applied

| Regime | Applies to | Additional fee |
| --- | --- | --- |
| Table B (Annexure, Item B) | Most event-based forms | 2× / 4× / 6× / 10× / 12× of the normal fee; higher column 3× / 6× / 9× / 15× / 18× for a repeat INC-22 or PAS-3 within 365 days; s.139/s.157 rows at 1× (to 15 days) and 2× (16–30 days) |
| Clause D | AOC-4 family, MGT-7, MGT-7A, CSR-2, CRA-4 (s.92 / s.137) | Flat ₹100 per day of delay, no ceiling |
| Clause E(b)(B) | CHG-1, CHG-9 created/modified on or after 02.11.2018 | 3× (small/OPC) or 6× (others) plus ad valorem: 0.025% / 0.05% (caps ₹1 lakh / ₹5 lakh) up to 30 days late, 0.05% / 0.10% (caps ₹2 lakh / ₹10 lakh) for 31–90 days; barred beyond 120 days (CHG-8) |
| Item VII | DIR-3 KYC Web | Nil in the triennial window; ₹5,000 late or for DIN reactivation; ₹500 for an event re-filing |
| Item 8 | INC-22A | ₹10,000 + Table B |
| LLP day-wise | LLP Form 8 / Form 11 | ₹100 / ₹200 per day, no ceiling |
| Flat | STK-2 ₹5,000; RUN ₹1,000; RUN-LLP ₹200; MSG-13 ₹1,000 per month; AGM extension ₹5,000 + Table B | as stated |

## Statutory sources

| Item | Source |
| --- | --- |
| Normal filing fee (Table A, item 5) | Registration Offices and Fees Rules, 2014 — substituted w.e.f. 26.01.2018 |
| Table B | Substituted w.e.f. 01.07.2022, G.S.R. 12(E) |
| Clause D — ₹100/day for s.92/s.137 | Second Amendment Rules, 2018 (w.e.f. 01.07.2018) |
| Clause E — charges | Third Amendment Rules, 2019 (w.e.f. 01.08.2019) |
| DIR-3 KYC Web fee (item VII) | Amendment Rules, 2026, G.S.R. 300(E) dated 21.04.2026 |
| Triennial DIN KYC | Rule 12A, Companies (Appointment and Qualification of Directors) Rules, 2014 (G.S.R. 943(E), w.e.f. 31.03.2026) |
| Due dates | s.92(4), s.137(1), s.139(1)/(6)/(7), s.12(1), s.10A, s.96(1); Rule 16(3) (DPT-3); Rule 12(1B) Accounts Rules (CSR-2); S.O. 368(E) para 3 (MSME-1: 31 Oct / 30 Apr); Rule 9A(8)/9B(5) (PAS-6: 60 days); Rules 24, 25 LLP Rules 2009 |
| Waivers | General Circular No. 05/2026 (24.10.2026); General Circular No. 06/2026 (27.10.2026) |
| Civil penalties (warning only) | s.92(5), s.137(3), s.10A(2) — Companies Act, 2013, as amended by the Companies (Amendment) Act, 2020 (w.e.f. 21.12.2020); adjudication under s.454 |

## Structure

```
index.html          markup: hero, 3-step calculator, results rail, statutory explainers
css/styles.css      design tokens (light + dark), layout, components
js/data.js          form catalogue, Table A/B, waiver windows, civil-penalty map, categories, advance-tax schedule
js/engine.js        pure calculation engine (due dates, delays, fees, waivers) — no DOM
js/app.js           state, rendering and interactions
```

`engine.js` and `data.js` also work under Node (`require`), which is how the calculation suite runs.

## Verification

A 64-case calculation suite plus a 58-case cross-verification suite run against the engine. The cross-verification suite checks the numbers against the statutory text: AOC-4/MGT-7 at ₹100/day flat, Table B boundaries, the s.139 rows, the INC-22 higher column, the GC 05/2026 and 06/2026 windows (inside and after), CHG-1 ad valorem and caps, MSME-1 fixed dates, PAS-6 60-day dates, DIR-3 KYC triennial cycles, LLP and DPT-3, STK-2 and INC-22A, and the civil-penalty warnings. Browser runs checked rendering, combobox, duplicate handling, persistence, CSV download, and zero horizontal overflow at 390 px. Muted text clears WCAG AA contrast in both themes.

## Limitations

- Fees follow the Rules as amended up to the General Circulars of 27 October 2026; the MCA V3 challan preview is authoritative.
- The civil penalties under s.92(5), s.137(3), s.10A(2) and s.405(4) are not added to the challan — they are adjudicated separately by the ROC under s.454, and late rows carry a warning where one may apply. Interest and professional fees are not modelled.
- DPT-3 uses 30 June following the end of the financial year — the working date MCA applies; Rule 16(3) read literally points to the year in which the financial year ends, and the calculator follows the working practice.
- OPC/small-company AGM treatment and first-auditor timelines are driven by the options you choose — check the branch shown on each row.
- The backlog covers the incorporation year through the **review year** you select; move the review year later to extend it. ADT-1 in the year of incorporation is dated from the incorporation (the Board meeting appointing the first auditor, s.139(6)); later years use the statutory AGM, 30 September.
- CSR-2 due dates for FY 2020-21 to 2023-24 were separately notified and are not modelled; from FY 2024-25 it is a linked addendum to AOC-4.

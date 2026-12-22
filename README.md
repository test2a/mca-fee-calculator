# MCA Fee & Penalty Calculator

A single-page, dependency-free ROC/MCA fee calculator built from the **Companies (Registration Offices and Fees) Rules, 2014**, the **Companies Act, 2013**, the **LLP Rules, 2009** and the MCA's 2026 fee-waiver circulars. It computes the normal filing fee, the additional fee on delay, the DIN KYC item fee and the LLP Annexure A fees for any combination of forms, dates and capital — in the browser, with no build step and no server.

## Run it

Open `index.html` directly in a browser (works over `file://`), or serve the folder:

```bash
python3 -m http.server 8000
# → http://localhost:8000
```

## What it does

- **Entity & capital** — private/public, OPC, small company, company without share capital, or an LLP, plus the nominal share capital (formatted as you type). Choosing LLP relabels that field as the partners' **total contribution** (with the Annexure A slabs), hides the AGM field, and switches the ledger and presets to LLP forms.
- **Plan date** — pick the intended filing/challan date; every due date and delay is recomputed against it.
- **Pending forms ledger** — 72 forms (searchable) or a preset (annual set, DIR-3 KYC, incorporation, adjudication risk). Each row shows the due date, delay and the exact challan, and expands to the fee build-up, its rule reference and per-form controls.
- **Per-form controls** — event dates, half-year for MSME-1/PAS-6/NDH-3, the Table B higher column for repeat INC-22/PAS-3, KYC scenario, the amount secured for CHG-1/CHG-9, and quantity.
- **Waiver windows** — MCA General Circulars 05/2026 (AOC-4 family to 31 Dec 2026, MGT-7/7A to 31 Jan 2027 for FY 2025-26) and 06/2026 (CRA-4 to 31 Dec 2026) remove the additional fee inside the window. After it, the fee runs from the original due date.
- **Civil-penalty warnings** — where a late filing can attract a civil penalty (s.92(5), s.137(3), s.10A(2), s.405(4)), the row carries a warning. The penalty is adjudicated separately by the ROC under s.454 and is never added to the challan.
- **Compliance history** — once a date of incorporation is set (and the review year is that year or later) the tool asks two questions in order:
  - **Incorporation stage** — were the filings due on incorporation made? For a company: INC-22 (30 days), INC-20A (180 days) and ADT-1 for the first auditor (Board appointment, s.139(6)). For an LLP: Form 3 (30 days).
  - **No** → assumes nothing else was done and loads the **full backlog** from the incorporation year through the review year: the incorporation-stage forms plus every annual filing (company: AOC-4, MGT-7, ADT-1, DPT-3 each year + DIR-3 KYC; LLP: Form 8 and Form 11 each year). The annual set dates from the **first AGM**, held within 9 months of the close of the first financial year (s.96(1)) — 31 December for a 31 March year-end.
  - **Yes** → asks the **annual** question (first AGM through the review year). **No** loads the annual backlog; **Yes** shows just the review year's pending set.
  Each backlog row carries its own financial year (FY chip) and is resolved against that year's statutory AGM. Half-yearly forms (MSME-1, PAS-6) are company-specific and added from the search.
- **Results** — total challan, split of normal vs additional fee, the forms carrying the most delay cost, the fee if you file 7/15/30/60/90 days later, and a compliance agenda.
- **Export & persistence** — copy a plain-text summary or download a CSV; state is saved to `localStorage`. Dark mode follows the OS by default.

## Fee regimes applied

| Regime | Applies to | Additional fee |
| --- | --- | --- |
| Table B (Annexure, Item B) | Most event-based forms | 2× / 4× / 6× / 10× / 12× of the normal fee; higher column 3× / 6× / 9× / 15× / 18× for a repeat INC-22 or PAS-3 within 365 days; s.139/s.157 rows (ADT-1) at 1× (to 15 days) and 2× (16–30 days), then Table B — normal fee is Table A by capital |
| Clause D | AOC-4 family, MGT-7, MGT-7A, CSR-2, CRA-4 (s.92 / s.137) | Flat ₹100 per day of delay, no ceiling |
| Clause E(b)(B) | CHG-1, CHG-9 created/modified on or after 02.11.2018 | 3× (small/OPC) or 6× (others) up to 30 days late; more than 30 and up to 90 days: same plus ad valorem 0.025% / 0.05% of the amount secured (caps ₹1 lakh / ₹5 lakh); barred beyond 120 days from creation (CHG-8) |
| Item VII | DIR-3 KYC Web | Nil in the triennial window; ₹5,000 late or for DIN reactivation; ₹500 for an event re-filing |
| Rule 25A(2) | INC-22A (ACTIVE) | Flat ₹10,000 in the delayed case — no additional fee on top |
| LLP Annexure A (normal fee) | LLP Form 3, Form 8, Form 11 | Normal fee by total contribution: ₹50 / ₹100 / ₹150 / ₹200 / ₹400 / ₹600 (up to ₹1L / ₹5L / ₹10L / ₹25L / ₹1cr / above) |
| LLP Annexure A (additional fee) | LLP Form 8 / Form 11 | Multiple of the normal fee: small LLP 1× / 2× / 4× / 6× / 10× / 15×; other LLP 1× / 4× / 8× / 12× / 20× / 30× (up to 15 / 30 / 60 / 90 / 180 / 360 days); beyond 360 days: 15× / 30× plus ₹10 / ₹20 for every day beyond 360 |
| LLP Annexure A (other forms) | LLP Form 3 and other event-based LLP forms | Same ladder; beyond 360 days a flat 25× (small) / 50× (other) — no per-day rider |
| Nil fee | MSME-1 | No filing fee and no late fee — s.405(4) penalty only |
| Flat | STK-2 ₹10,000; RUN ₹1,000; RUN-LLP ₹200; MSG-13 ₹1,000 per month; AGM extension ₹5,000 + Table B | as stated |

## Statutory sources

| Item | Source |
| --- | --- |
| Normal filing fee (Table A, item 5) | Registration Offices and Fees Rules, 2014 — substituted w.e.f. 26.01.2018 |
| Table B | Substituted w.e.f. 01.07.2022, G.S.R. 12(E) |
| Clause D — ₹100/day for s.92/s.137 | Second Amendment Rules, 2018 (w.e.f. 01.07.2018) |
| Clause E — charges | Third Amendment Rules, 2019, G.S.R. 340(E) dated 30.04.2019 (w.e.f. 01.08.2019) — 3×/6× up to 30 days; 31–90 days adds ad valorem 0.025%/0.05% (caps ₹1 lakh/₹5 lakh) |
| DIR-3 KYC Web fee (item VII) | Amendment Rules, 2026, G.S.R. 300(E) dated 21.04.2026 |
| Triennial DIN KYC | Rule 12A, Companies (Appointment and Qualification of Directors) Rules, 2014 (G.S.R. 943(E), w.e.f. 31.03.2026) |
| Due dates | s.92(4), s.137(1), s.139(1)/(6)/(7), s.12(1), s.10A, s.96(1); Rule 16(3) (DPT-3); Rule 12(1B) Accounts Rules (CSR-2); S.O. 368(E) para 3 (MSME-1: 31 Oct / 30 Apr); Rule 9A(8)/9B(5) (PAS-6: 60 days); Rules 24, 25 LLP Rules 2009 |
| Waivers | General Circular No. 05/2026 (24.10.2026); General Circular No. 06/2026 (27.10.2026) |
| Civil penalties (warning only) | s.92(5), s.137(3), s.10A(2), s.405(4) — Companies Act, 2013, as amended by the Companies (Amendment) Act, 2020; adjudication under s.454 |
| First AGM | s.96(1) — within 9 months of the close of the first financial year (31 December for a 31 March year-end) |
| LLP fees | Annexure A, LLP Rules 2009, as substituted by the LLP (Amendment) Rules, 2022 — G.S.R. 109(E) dated 11.02.2022 (w.e.f. 01.04.2022): contribution slabs, multiplier ladder, Forms 8/11 beyond-360 rule; Rules 21, 24, 25 |
| INC-22A (ACTIVE) | Rule 25A(2), Companies (Incorporation) Rules, 2014 (G.S.R. 144(E), 21.02.2019; dates by G.S.R. 332(E), 25.04.2019) — ₹10,000 flat in the delayed case |
| STK-2 | Rule 4(1), Companies (Removal of Names of Companies from the Register of Companies) Rules, 2016 — ₹10,000 since 10.05.2019 (G.S.R. 350(E)); C-PACE amendment G.S.R. 298(E), 17.04.2023 (w.e.f. 01.05.2023) |
| MSME-1 | S.O. 368(E) dated 22.01.2019 (as amended by S.O. 2751(E), 15.07.2024) — no filing fee, no late fee; penalty s.405(4) |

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

A 64-case calculation suite plus a 58-case cross-verification suite run against the engine. The cross-verification suite checks the numbers against the statutory text: AOC-4/MGT-7 at ₹100/day flat, Table B boundaries, the s.139 rows (ADT-1 on the Table A normal fee: ₹800 for 5 days late at ₹10 lakh capital), the INC-22 higher column, the GC 05/2026 and 06/2026 windows (inside and after), CHG-1 Clause E (no ad valorem up to 30 days; 0.025%/0.05% with ₹1 lakh/₹5 lakh caps for 31–90 days), MSME-1 fixed dates (nil fee, s.405(4) warning), PAS-6 60-day dates, DIR-3 KYC triennial cycles, LLP Annexure A (contribution-slab normal fee, multiplier ladder, Form 8/11 beyond-360 rule: 15×/30× + ₹10/₹20 per day), DPT-3, STK-2 (₹10,000 since 10.05.2019) and INC-22A (flat ₹10,000), the first-AGM 31 December due dates, and the civil-penalty warnings. The figures were cross-checked against independent online calculators and resolved to the Gazette text where they differed (Clause E bands, LLP Forms 8/11 beyond 360 days, ADT-1 normal fee, STK-2, INC-22A). Browser runs checked rendering, combobox, duplicate handling, persistence, CSV download, the two-step compliance flow for companies and LLPs, and zero horizontal overflow at 390 px. Muted text clears WCAG AA contrast in both themes.

## Limitations

- Fees follow the Rules as amended up to the General Circulars of 27 October 2026; the MCA V3 challan preview is authoritative.
- The civil penalties under s.92(5), s.137(3), s.10A(2) and s.405(4) are not added to the challan — they are adjudicated separately by the ROC under s.454, and late rows carry a warning where one may apply. Interest and professional fees are not modelled.
- DPT-3 uses 30 June following the end of the financial year — the working date MCA applies; Rule 16(3) read literally points to the year in which the financial year ends, and the calculator follows the working practice.
- OPC/small-company AGM treatment and first-auditor timelines are driven by the options you choose — check the branch shown on each row.
- The backlog covers the incorporation year through the **review year** you select; move the review year later to extend it. In the first financial year the annual filings run from the statutory first AGM date (31 December, s.96(1)); later years use the statutory AGM, 30 September. The first-auditor ADT-1 (dated from incorporation, s.139(6)) is a separate row from the first-AGM appointment ADT-1.
- LLP deadlines (Form 8, Form 11) run on the Financial Year under review. The small/other LLP category is a branch you choose; the small-LLP test (contribution ≤ ₹25 lakh and turnover ≤ ₹40 lakh) is not derived from the inputs. The normal fee uses the contribution entered in the capital field.
- The CCFS-2026 scheme closed on 15 September 2026 and is not applied.
- CSR-2 due dates for FY 2020-21 to 2023-24 were separately notified and are not modelled; from FY 2024-25 it is a linked addendum to AOC-4.

## License

The project is released under the **GNU Affero General Public License v3.0** — see [LICENSE](LICENSE).

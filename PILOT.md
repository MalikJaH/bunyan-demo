# Pilot protocol — Bethlehem engineering offices

Goal: confirm Bunyan's results match how Bethlehem engineers do early plot studies today, on real
plots, before wider use. Target: **3–5 offices, at least 5 real plots in total**.

## Before the pilot (owner)
1. **Verified rules.** For every zone used in Bethlehem, enter on the Rules page: coverage, max floors,
   front/side/rear setbacks, min plot area, parking per unit, **source document + article + effective
   date**, and the engineer who verified it. Have a second engineer check each value.
2. Settle the open rule questions below with the municipality or a senior engineer, and record the
   answer as a source on the rule (or as a known limit in the help page).
3. Deploy with Supabase (see `app/README.md`), make one admin, turn on backups.
4. Create each pilot office's owner account; owners invite their engineers from Settings.

## Open rule questions
- **Corner plots:** is the edge opposite a street a rear setback or a side setback? (Bunyan defaults
  to rear; engineers can override per edge.)
- Are balconies/projections allowed inside setbacks, and do they count toward coverage?
- Basement/parking floors: do they count toward floors or building percentage?
- Minimum parking per apartment size, and whether street parking can count.
- Rounding: are setbacks measured to the plot boundary or the boundary after road widening?

## Comparison run (per plot)
| Step | Engineer (manual) | Bunyan |
|---|---|---|
| Plot area | from survey | from DXF / drawn outline |
| Area inside setbacks | | |
| Allowed floor area (coverage) | | |
| Governing limit | | |
| Floors, total built area | | |
| Apartments, parking | | |
| Compliance verdict | | |

**Tolerance:** areas within **±2 %** (or ±5 m², whichever is larger); floors, apartments, parking and
verdict must match exactly. Any mismatch is logged with the plot, the two values and the reason
(engine bug, rule value, rule interpretation, or manual error).

Use the plot's real survey DXF where possible. Keep the issued Bunyan report (its reference number)
with the engineer's manual study.

## What to measure
- Mismatches per plot and their cause (above).
- Time to a first study: manual vs Bunyan.
- Usage from `public.events` (studies created, DXFs imported, reports issued) per office per week.
- Engineers' feedback on the report: would they hand it to a client as-is? What's missing?

## Exit criteria
- ≥ 5 plots compared, all within tolerance (or the cause fixed).
- Every rule used has a source and a verifier.
- At least 3 offices have issued a report to a real client.

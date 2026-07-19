# Human Review

## intent-shape — interrogation batches capped at 10, concern-grouped (2026-07-10)

Session: b145455b-dc11-4d0a-814d-352af79f08ce (kitty foyer, ~/ai)
Commit: uncommitted (working tree on top of 80dab33)

Change: shape-interrogator's Sift stage now clusters surviving questions by concern, serves at most 10 from the 1-3 hottest clusters (depth over breadth), and names deferred clusters in `held_concerns[]`. Sift runs at effort:high. SKILL.md stop rule now requires empty `held_concerns` plus one full-probe flush round if the doc converges while concerns remain held.

- [ ] Review sift prompt changes:
```
rg -n "CLUSTER|held_concerns|AT MOST 10" skills/intent-shape/workflows/shape-interrogator.js
```
- [ ] Review SKILL.md loop contract (step 1 batch cap, step 8 stop rule):
```
rg -n "capped at 10|held_concerns" skills/intent-shape/SKILL.md
```
- [ ] Syntax re-check (workflow body runs inside an async fn, so wrap before node --check):
```
{ echo 'async function wf(){'; sed 's/^export const meta/const meta/' skills/intent-shape/workflows/shape-interrogator.js; echo '}'; } > /tmp/si.mjs && node --check /tmp/si.mjs && echo OK
```
- [ ] Field-test: run one interrogation round on a real shape doc; confirm batch ≤10, questions ordered by concern, `held_concerns` non-empty on a rich doc.
- [ ] Watch point: shape-board (`serve.mjs`) does not render the new `concern` field — grouping is carried by batch ordering only. Decide whether the board should show concern headers.

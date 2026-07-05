# explore-latent — Intent-shape

> *Status: drafting (cold-start, written after the skill — reverse dogfood)*
> *Last touched: 2026-06-22*

## Intent-shape

**Parti:** Scouts map the fog into whole routes; you cut to the one that proves the scariest thing first, poke it cheap, and only then commit — the path is earned step by step, never handed over whole.

Standing at the edge of a bounded-but-unwalked project, you are not paralyzed and you are not handed a finished build to rubber-stamp. The next move is always the same shape: send scouts into the unknown, get back whole candidate routes, narrow to the one that front-loads the riskiest assumption, and prove that assumption with the cheapest possible artifact before a single real thing is built. Every committed step has already paid for itself with evidence. The felt thing is *confidence that the next step is the right-riskiest one, earned by cheap evidence rather than faith in a plan* — and the relief of never owing the project a leap you haven't tested.

## Inviolates

1. **Scouts generate the options; the main loop only cuts.** *Would kill:* let the main loop generate the candidate paths and it anchors on its first idea — the "widening" becomes theater, one path wearing three hats. The skill collapses into "AI proposes a plan," the exact thing being rejected. *Subtraction check: fails — does not survive. REAL.*
2. **The riskiest assumption is validated first.** *Would kill:* build systems before proving the load-bearing assumption and you discover the fatal flaw after sinking the most cost. Becomes ordinary waterfall; find-the-fun-first is gone. *Subtraction check: fails — does not survive. REAL.*
3. **No step is committed without a poke — and the poke is the cheapest artifact that isolates the assumption, never a finished system.** *Would kill:* arm a `/goal` on an unvalidated assumption and the loop runs toward an unproven target on faith; "earned, never pre-drawn" dies. Make pokes expensive and you smuggle "deliver the artifact" back in — you can no longer afford to be wrong. *Subtraction check: fails — does not survive. REAL.*
4. **Rules are testable, not sacred.** *Would kill:* treat inviolates and anti-shapes as unquestionable and a false constraint silently strangles good paths forever; the doc rots into accumulated superstition. (Self-referential: this inviolate must itself be testable.) *Subtraction check: the skill keeps running but slowly corrupts — REAL, on a longer timescale.*
5. **Build is the last resort — explore to exhaustion, build only to open the next frontier.** *Would kill:* arming a `/goal` as the default end of every cycle; treating "ship a step" as the cadence; building to show progress rather than to learn. The cycle's output is a sharper frontier; the build is the rare exception that buys the next one — the built artifact is a probe, not a deliverable. And when a build *is* warranted, prototype first under risk or uncertainty (throwaway, proto-buddy); commit real code only when the work is low-risk and low-uncertainty — boring and certain. (Distinct from #3: #3 forbids building *unproven* things; #5 forbids building *prematurely* even proven ones, before exploration is exhausted and a build is the only way to see what's next.) *Subtraction check: fails — does not survive. A build-eager explore-latent is just a task-runner; the "explore the latent space" thesis dies.*

> Dogfood finding (2026-06-22): inviolates 1 and 2 are the session's "Two Laws." Both passed the subtraction check — they are real inviolates, not preferences. The skill does not survive their violation.

## Anti-shapes

- **The omniscient plan.** *Temptation:* the main loop writes the whole golden path itself because it "already sees it." (Felt directly — the map-completeness menu was a main-thread decision until the architect said "subagent exploration.")
- **Felting the path.** *Temptation:* fan scouts, admire routes, re-fan, never arm a goal — admiring maps instead of walking. (Guarded by the anti-skill check.)
- **Handoff theater.** *Temptation:* write elaborate handoff docs that look like progress when no poke actually happened. The "diary holds it" without the file being real.
- **Sacred rules.** *Temptation:* treat an inviolate as unquestionable and let a false one kill paths. (Pairs against inviolate 4.)
- **Re-fan churn / amnesiac re-tread.** *Temptation:* scouts map full detailed paths every cycle, with no memory of prior fans, so they re-propose the same routes — the loop revisits its own ground. *Resolved 2026-06-22 (reproduced in the wild — ran 2x, got the same path):* memory is mandatory — the ledger's seen-paths are injected into every fan after the first, the main loop dedups, and an all-seen fan is named as **convergence** (cut or advance), not spun again. See SKILL.md "Path memory & convergence."

## Seeds

**First seed:** Fan 3 scouts on one real frontier and get back **3 genuinely divergent whole paths plus one defensible cut.** — *if grown alone, proves the thesis because:* the entire skill rests on scouts widening into real disagreement and the narrowing blades picking a clear winner. If scouts converge, or the cut is arbitrary, nothing downstream matters. This is the riskiest-to-fake primitive and it is exactly the dogfood's first action — the seed is the next frontier.

<!-- Later seeds (the poke loop, the /goal arming, the .ai/latent persistence) are earned only once the fan-out + cut is proven to produce real signal. Do not pre-enumerate. -->

---

## Scaffolding register

Replaceable, in service, no emotional attachment:

- 3 scouts (the *number* — could be 2 or 5; the fan-out is the inviolate, not the count).
- The scout archetype *palette* (conventional / risk-first / contrarian / greedy). Divergence is the inviolate; the specific archetype names are a useful, growable convenience — add or drop them freely.
- proto-buddy as the poke tool (any cheap pokeable artifact works).
- The `.ai/latent/explore/<path>/{a,b,c}/` layout (a convenience for findings, not the shape).
- The handoff format / `/goal` mechanism (the *arming* matters; the harness command is the vehicle).
- The 4-questions-per-call batching rule (ergonomics, not shape).

---

## Changelog

- 2026-06-22 — Cold-start draft, written after the skill (reverse dogfood). Subtraction check run live: Two Laws (inviolates 1, 2) confirmed REAL. One anti-shape (re-fan churn) left `[hazy]` — known unresolved tension. First seed identified as the fan-out-plus-cut, which is also the next explore-latent frontier.
- 2026-06-22 — Scout archetype palette grown to 7, each tagged with the axis it opens (expected / uncertainty / goal-validity / speed / durability / failure / leverage). Added greedy, then steward, saboteur, bricoleur. Divination finding: the **leverage** axis (Bricoleur) was the skill's secret blind spot — a validation-engine that worships cheap evidence yet never reached for the cheapest evidence of all (proof that already exists). Spanning rule added: choose archetypes to span axes, not multiply flavors.
- 2026-06-22 — **Build demoted to last resort (new inviolate #5 + Law 3).** Architect: the skill was "too enamored with doing goals" — it armed a `/goal` every cycle as if shipping were the point. Reframe: the cycle's output is a sharper *frontier*; building is the rare exhaustion-threshold move, justified only when exploration is spent AND building is the only way to reveal the next frontier (the artifact is a probe, not a deliverable). Added Law 3, a two-condition build gate in step 5, inviolate #5, and reversed the anti-skill check (build-eager is now named the *common* sin; the old check shamed exploring-over-arming, which was backwards). Earned: armed the prose poke and built compile/stitch when a *walk* would have shown the answer was one seam away — built before the frontier was explored. Also: when the build gate opens, prototype-vs-build splits on risk/uncertainty — risky or uncertain → throwaway prototype (proto-buddy); only boring+certain work earns real committed code. Test: "would committing this teach me anything I don't already know?" yes → prototype, no → build.
- 2026-06-22 — **Three-state seed model + Walk-first phase added.** Reframe (architect): Claudy Appleseed *discovers* seeds, doesn't only plant them. Seeds = **planted** (intent-shape's first, a hypothesis) / **existing** (already in the ground — uncover by walking the project) / **discovered** (surfaced by fan+poke). Added a mandatory Walk-first seed-inventory phase before the first fan — an asset inventory (what to build *from*), distinct from the gap audit (gaps *against* the shape) — fed to every scout so they don't forage cold. Earned: the thought-wright writing run fanned 4 scouts before noticing the corpus was already ordered markdown and the compose-primitive was lying in existing traversal code. "A" chosen: planting starts seed #1, discovery grows #2..n.
- 2026-06-22 — **Path memory & convergence added** (re-fan-churn anti-shape reproduced in the wild: ran 2x, got the same path). Root cause: the Workspace wrote paths but nothing read them back, so every fan started cold and re-trod. Fix: a `PATH.md` ledger per exploration (target / working-path / seen-paths / frontier-queue / log); seen-paths injected into every fan after the first; main loop dedups; all-seen fan = convergence (cut or advance), not a re-spin. Also names the non-bug: an unchanged frontier reproduces its path by design — that's a signal to commit or reframe, not to re-fan.

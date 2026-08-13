# Project Context

> **Note**: This document references entities in `.ai/know/spec-graph.json` and `.ai/know/code-graph.json`. Use the **know-tool skill** to query these graphs for detailed information.

## Purpose

`shape-development` is a Claude Code plugin for 0-to-1 development. It supplies five skills that run in sequence: articulate a project's felt-shape before any code exists, chart the option-space into a validated DAG, drive one route of that DAG to completion, dispose of the resulting decisions through a keyboard-driven board, and detect drift between stated intent and the code that follows.

The project has no runtime of its own. Its deliverable is the skill set, and its executable surface is limited to board servers, workflow scripts, and their tests.

**Key Users**: `user:developer`, `user:agent`
**Primary Objectives**: `objective:articulate-shape`, `objective:chart-path`, `objective:drive-build`, `objective:dispose-output`, `objective:hold-coherence`
**Core Features**: `feature:intent-shape`, `feature:explore-latent`, `feature:flight-trajectory`, `feature:shape-board`, `feature:shape-coherence-wizard`

## Tech Stack

**Language**: JavaScript (ESM). Markdown carries the skill definitions; HTML carries the board templates.
**Frameworks**: None. The workflow scripts run inside the Claude Code Workflow harness, which injects `agent()`, `parallel()`, `phase()` and `log()` as globals rather than as imports.
**Key Dependencies**: Node builtins only — `external-dep:node-http`, `external-dep:node-fs`, `external-dep:node-url`, `external-dep:node-path`, `external-dep:node-child-process`, `external-dep:node-assert`.

There is no `package.json`. The repository declares no third-party dependency and no build step.

## Architecture Overview

The plugin divides into two layers. Skill documents (`SKILL.md`) hold the method and are read by the agent. Executable modules hold the mechanics the method delegates to.

Three executable groups exist:

1. **Board servers** — `module:serve` runs one shot: it injects a payload at the sentinel `/*__SHAPE_BOARD_PAYLOAD__*/ null`, serves a template, blocks on `POST /submit`, then exits. `module:serve-live` holds a persistent channel and spawns `claude -p` for server-side question generation and reconcile.
2. **Workflow scripts** — `module:flight-trajectory-engine` walks a `dag.json` in waves. `module:shape-interrogator` and `module:adjacent-possible` fan lenses through parallel agents and sift the results. `module:depth-questions` and `module:start-49` seed and deepen question trees.
3. **Tests** — five synthetic keydown drivers under `package:shape-board-test` render the board screen after each keystroke and assert the resulting state.

**Core Modules**: `module:serve`, `module:serve-live`, `module:flight-trajectory-engine`, `module:shape-interrogator`, `module:adjacent-possible`
**Packages**: `package:shape-board`, `package:shape-board-test`, `package:shape-board-workflows`, `package:intent-shape-workflows`, `package:flight-trajectory`
**Integration Points**: `module:serve` → `component:board-server`, `module:serve-live` → `component:live-board-server`, `module:flight-trajectory-engine` → `component:leg-engine`

### Architecture Patterns

Fan-and-sift dominates the workflow scripts: dispatch many cheap parallel agents across a fixed lens list, then reduce the output to a bounded batch and name what was deferred rather than dropping it silently.

The boards follow a single contract. Every template accepts an injected payload at one sentinel, posts dispositions to `/submit`, and returns JSON. Adding a board means adding an HTML file that honours that contract; the server is unchanged.

`feature:flight-trajectory` splits conductor from engine. The conductor is a skill document that presents gate-0 and arms the engine; the engine is a headless script that returns one of six statuses and never prompts.

## Project Conventions

### Code Style

ESM throughout, with `node:`-prefixed builtin imports. No formatter or linter is configured. Files carry a leading comment block naming the file and its responsibilities.

### Testing Strategy

Tests are plain Node scripts run directly — there is no test runner, no configuration file, and no coverage target. `tree-depth.test.mjs` and `live.test.mjs` use `node:assert/strict`. The `monkey*.mjs` drivers emulate DOM and keyboard events in-process and render the screen after each keystroke, which makes board behaviour inspectable without a browser.

### Git Workflow

Commit subjects use a lowercase `scope: summary` form (`grid-board: uniform-answer table board`). Feature branches are named for the work rather than by a fixed prefix; both `shape-grid-board` and `task/board-confirm-and-close` are present. No CI configuration exists in the repository.

## Domain Context

`PIPELINE.md` defines the ordering between skills and keys each stage to a grammatical tense as a memory aid: Shape (shall), Reqs (shall), Fit (would), Know (is), Todos (will), Build (is again). Its entry question — whether the four shape sections exist yet — routes the operator to cold-start, warm mode, `explore-latent`, or straight to build.

**Business Logic**: `business-logic:tense-pipeline`, `business-logic:erosion-vs-drift`, `business-logic:batch-cap`, `business-logic:gate-cost-split`
**Data Models**: `data-model:dag-json`, `data-model:board-payload`, `data-model:seed-json`

`data-model:dag-json` is the contract between `feature:explore-latent` and `feature:flight-trajectory`; its schema authority is `skills/flight-trajectory/dag-contract.md`.

## Important Constraints

**Technical**: `constraint:requirements-cap` limits section 4 of the shape document to nine requirements, each with a binary test. `constraint:hot-lane-cap` limits the `adjacent-possible` hot lane to four items. Interrogation batches are capped at ten questions, with deferred clusters named in `held_concerns[]`.
**Security**: `module:serve` guards static file serving by rejecting any resolved path that escapes `STATIC_DIR` (`operation:traversal-guard`). No authentication exists; the boards are intended for localhost use by a single operator.
**Deployment**: Distributed as a Claude Code plugin via `.claude-plugin/plugin.json` (version 0.1.0). No packaging, publishing, or CI pipeline is defined.

## Graph Summary

**Spec Graph**: 44 entities, 28 references, 35 graph nodes, 86 dependencies — maps user intent through features to operations
**Code Graph**: 18 entities, 26 references, 18 graph nodes, 57 dependencies — maps modules, packages, and their verified imports
**Status**: both graphs pass `know check validate`

Cross-graph coverage: components 11/11 (100%), modules 13/13 (100%), features 0/5.

### Known gaps

No `feature` entity carries a `code-link`. Coverage is established one level down, at `component`, where every component maps to its implementing modules. Feature-level links would be derivable from those but were not written.

The code graph was authored by hand. `know gen codemap` returns zero files for this repository: it maps JavaScript to an ast-grep ruleset declaring `language: typescript`, which matches no `.js` or `.mjs` file. The command exits 0 regardless, so its output cannot be used as a completeness signal here.

The 20 HTML board templates are represented as `interface` references rather than as code entities. `know` has no entity type for a static template, and the templates hold no importable structure.

---

*For detailed graph exploration, activate the know-tool skill*

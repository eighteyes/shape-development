#!/usr/bin/env bash
# build-cross-links.sh
# Add bidirectional code-link references between spec-graph.json and code-graph.json.
# Responsibilities:
#   - Spec side: one code-link per component naming the modules that implement it
#   - Code side: one code-link per module naming the feature and component it realizes
set -euo pipefail
cd "$(dirname "$0")/../.."
S=".ai/know/spec-graph.json"
C=".ai/know/code-graph.json"
s() { know -g "$S" "$@"; }
c() { know -g "$C" "$@"; }

# ---------- spec side: component -> modules ----------
s add code-link board-server-code '{"modules":["module:serve"],"classes":[],"packages":[],"status":"complete"}'
s add code-link live-board-server-code '{"modules":["module:serve-live"],"classes":[],"packages":[],"status":"complete"}'
s add code-link leg-engine-code '{"modules":["module:flight-trajectory-engine"],"classes":[],"packages":["package:flight-trajectory"],"status":"complete"}'
s add code-link shape-interrogator-code '{"modules":["module:shape-interrogator"],"classes":[],"packages":["package:intent-shape-workflows"],"status":"complete"}'
s add code-link adjacent-possible-code '{"modules":["module:adjacent-possible"],"classes":[],"packages":["package:intent-shape-workflows"],"status":"complete"}'
s add code-link depth-generator-code '{"modules":["module:depth-questions","module:start-49"],"classes":[],"packages":["package:shape-board-workflows"],"status":"complete"}'
s add code-link board-harness-code '{"modules":["module:monkey","module:monkey2","module:monkey-grid","module:tree-depth-test","module:live-test"],"classes":[],"packages":["package:shape-board-test"],"status":"complete"}'
s add code-link board-templates-code '{"modules":["module:serve-static"],"classes":[],"packages":["package:shape-board"],"status":"complete"}'
s add code-link dag-contract-code '{"modules":[],"classes":[],"packages":["package:flight-trajectory"],"status":"planned"}'
s add code-link shape-template-code '{"modules":[],"classes":[],"packages":[],"status":"planned"}'
s add code-link coherence-method-code '{"modules":[],"classes":[],"packages":[],"status":"planned"}'

s link component:board-server code-link:board-server-code
s link component:live-board-server code-link:live-board-server-code
s link component:leg-engine code-link:leg-engine-code
s link component:shape-interrogator code-link:shape-interrogator-code
s link component:adjacent-possible code-link:adjacent-possible-code
s link component:depth-generator code-link:depth-generator-code
s link component:board-harness code-link:board-harness-code
s link component:board-templates code-link:board-templates-code
s link component:dag-contract code-link:dag-contract-code
s link component:shape-template code-link:shape-template-code
s link component:coherence-method code-link:coherence-method-code

# ---------- code side: module -> feature/component ----------
c add code-link serve-spec-link '{"feature":"feature:shape-board","component":"component:board-server","status":"complete"}'
c add code-link serve-live-spec-link '{"feature":"feature:shape-board","component":"component:live-board-server","status":"complete"}'
c add code-link serve-static-spec-link '{"feature":"feature:shape-board","component":"component:board-templates","status":"complete"}'
c add code-link engine-spec-link '{"feature":"feature:flight-trajectory","component":"component:leg-engine","status":"complete"}'
c add code-link interrogator-spec-link '{"feature":"feature:intent-shape","component":"component:shape-interrogator","status":"complete"}'
c add code-link adjacent-spec-link '{"feature":"feature:intent-shape","component":"component:adjacent-possible","status":"complete"}'
c add code-link depth-spec-link '{"feature":"feature:shape-board","component":"component:depth-generator","status":"complete"}'
c add code-link start49-spec-link '{"feature":"feature:shape-board","component":"component:depth-generator","status":"complete"}'
c add code-link monkey-spec-link '{"feature":"feature:shape-board","component":"component:board-harness","status":"complete"}'
c add code-link monkey2-spec-link '{"feature":"feature:shape-board","component":"component:board-harness","status":"complete"}'
c add code-link monkey-grid-spec-link '{"feature":"feature:shape-board","component":"component:board-harness","status":"complete"}'
c add code-link tree-depth-spec-link '{"feature":"feature:shape-board","component":"component:board-harness","status":"complete"}'
c add code-link live-test-spec-link '{"feature":"feature:shape-board","component":"component:board-harness","status":"complete"}'

c link module:serve code-link:serve-spec-link
c link module:serve-live code-link:serve-live-spec-link
c link module:serve-static code-link:serve-static-spec-link
c link module:flight-trajectory-engine code-link:engine-spec-link
c link module:shape-interrogator code-link:interrogator-spec-link
c link module:adjacent-possible code-link:adjacent-spec-link
c link module:depth-questions code-link:depth-spec-link
c link module:start-49 code-link:start49-spec-link
c link module:monkey code-link:monkey-spec-link
c link module:monkey2 code-link:monkey2-spec-link
c link module:monkey-grid code-link:monkey-grid-spec-link
c link module:tree-depth-test code-link:tree-depth-spec-link
c link module:live-test code-link:live-test-spec-link

echo "cross-links complete"

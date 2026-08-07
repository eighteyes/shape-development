#!/usr/bin/env bash
#
# serve-static.sh
# Serve a shape-board template as a DURABLE static page, decoupled from any agent's lifetime.
# Responsibilities:
#   - stage a template into a scratch dir as index.html, injecting a payload at the sentinel if given
#   - refuse templates that have no on-screen result panel, since a static host has no /submit
#   - serve it detached (nohup + setsid-equivalent) so it survives the caller exiting or being reaped
#   - print the URL, optionally open a browser, and write a pidfile so it can be stopped again
#
# Why this exists: serve.mjs is a ONE-SHOT engine — it blocks on a single submit and exits, and it
# dies with the agent that spawned it. That is correct for the agent loop and wrong for every other
# use: showing a board to someone, leaving one open while you think, handing one to a human who is
# not sitting in front of an agent. Those need the board to outlive the conversation.
#
# The trade is explicit: a static host cannot receive a submit, so the human's dispositions come back
# through the template's on-screen JSON panel (copy button) rather than a POST. Only templates that
# render that panel are eligible; the check below enforces it rather than letting a board POST into
# the void and silently lose the work.
#
# Usage:
#   serve-static.sh <template.html> [payload.json] [--port N] [--no-open] [--stop]
#
# Examples:
#   serve-static.sh tour-board-standalone.html                    # demo fallback, auto port
#   serve-static.sh tour-board-standalone.html paths.json         # real payload, human copies JSON back
#   serve-static.sh tour-board-standalone.html --port 8731        # pin the port so the tab stays put
#   serve-static.sh --stop                                        # stop whatever this script started
#
set -euo pipefail

SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STATE_DIR="${WK_BOARD_STATIC_DIR:-${TMPDIR:-/tmp}/shape-board-static}"
PIDFILE="$STATE_DIR/.pid"
PORTFILE="$STATE_DIR/.port"

die(){ printf 'serve-static: %s\n' "$*" >&2; exit 1; }

stop_running(){
  local stopped=0
  if [[ -f "$PIDFILE" ]]; then
    local pid; pid="$(cat "$PIDFILE")"
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null && stopped=1
    fi
    rm -f "$PIDFILE"
  fi
  if [[ -f "$PORTFILE" ]]; then
    local port; port="$(cat "$PORTFILE")"
    local held; held="$(lsof -ti "tcp:$port" 2>/dev/null || true)"
    [[ -n "$held" ]] && { kill $held 2>/dev/null || true; stopped=1; }
    rm -f "$PORTFILE"
  fi
  [[ "$stopped" == 1 ]] && echo "serve-static: stopped" || echo "serve-static: nothing was running"
}

TEMPLATE=""; PAYLOAD=""; PORT=""; OPEN=1
while [[ $# -gt 0 ]]; do
  case "$1" in
    --stop)     stop_running; exit 0 ;;
    --port)     PORT="${2:-}"; [[ -n "$PORT" ]] || die "--port needs a number"; shift 2 ;;
    --no-open)  OPEN=0; shift ;;
    -h|--help)  sed -n '2,32p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *)
      if   [[ -z "$TEMPLATE" ]]; then TEMPLATE="$1"
      elif [[ -z "$PAYLOAD"  ]]; then PAYLOAD="$1"
      else die "unexpected argument: $1"; fi
      shift ;;
  esac
done

[[ -n "$TEMPLATE" ]] || die "no template given. Try: serve-static.sh --help"
# accept a bare template name (resolved against the skill dir) or an explicit path
[[ -f "$TEMPLATE" ]] || TEMPLATE="$SKILL_DIR/$TEMPLATE"
[[ -f "$TEMPLATE" ]] || die "template not found: $TEMPLATE"

# A static host has no /submit. A template with no on-screen result panel would collect the human's
# dispositions and drop them, which reads as "they submitted nothing" — the same silent data loss
# already recorded under Health. Refuse rather than lose the work.
if ! grep -q 'tb-json' "$TEMPLATE"; then
  die "$(basename "$TEMPLATE") has no on-screen result panel, so a static host would discard the
    human's submit. Use tour-board-standalone.html, or run this template through serve.mjs instead."
fi

mkdir -p "$STATE_DIR"

# Stage to a temp file and validate EVERYTHING before touching the running board. Killing first and
# validating second means a typo'd payload takes down the board the human was using and leaves them
# with nothing — the same shape as the result-truncation bug under Health. Nothing is stopped until
# the new page is known good.
STAGED="$(mktemp "${TMPDIR:-/tmp}/shape-board-staged.XXXXXX.html")"
trap 'rm -f "$STAGED"' EXIT

if [[ -n "$PAYLOAD" ]]; then
  [[ -f "$PAYLOAD" ]] || die "payload not found: $PAYLOAD"
  python3 - "$TEMPLATE" "$PAYLOAD" "$STAGED" <<'PY'
import json, sys
tpl_path, payload_path, out_path = sys.argv[1], sys.argv[2], sys.argv[3]
tpl = open(tpl_path).read()
try:                                             # parse first: a bad payload fails here, not in the browser
    payload = json.load(open(payload_path))
except json.JSONDecodeError as e:
    sys.exit('serve-static: %s is not valid JSON — %s' % (payload_path, e))
sentinel = '/*__SHAPE_BOARD_PAYLOAD__*/ null'
if sentinel not in tpl:
    sys.exit('serve-static: template has no payload sentinel — it cannot accept a payload')
open(out_path, 'w').write(tpl.replace(sentinel, json.dumps(payload)))
PY
  echo "serve-static: injected $(basename "$PAYLOAD")"
else
  cp "$TEMPLATE" "$STAGED"
  echo "serve-static: no payload — the template's own fallback applies"
fi

# Pick the port before stopping anything, so an unavailable port is not paid for with the old board.
RUNNING_PORT="$(cat "$PORTFILE" 2>/dev/null || true)"
if [[ -z "$PORT" ]]; then
  for p in $(seq 8731 8760); do
    # the port our own running instance holds is fair game — we are about to replace it
    if [[ "$p" == "$RUNNING_PORT" ]] || ! lsof -ti "tcp:$p" >/dev/null 2>&1; then PORT="$p"; break; fi
  done
  [[ -n "$PORT" ]] || die "no free port in 8731-8760"
elif [[ "$PORT" != "$RUNNING_PORT" ]] && lsof -ti "tcp:$PORT" >/dev/null 2>&1; then
  die "port $PORT is already in use by something this script did not start"
fi

# Everything validated — only now is it safe to take the old board down.
if [[ -f "$PIDFILE" ]] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
  echo "serve-static: replacing the board already running on port ${RUNNING_PORT:-?}"
  stop_running >/dev/null
fi
mv "$STAGED" "$STATE_DIR/index.html"
trap - EXIT

# Detached on purpose: nohup + disown so the board outlives this shell AND the agent that ran it.
cd "$STATE_DIR"
nohup python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
SERVER_PID=$!
disown "$SERVER_PID" 2>/dev/null || true
echo "$SERVER_PID" > "$PIDFILE"
echo "$PORT" > "$PORTFILE"

URL="http://127.0.0.1:$PORT/"
for _ in 1 2 3 4 5 6 7 8 9 10; do
  if curl -s -o /dev/null --max-time 1 "$URL"; then break; fi
  sleep 0.2
done
curl -s -o /dev/null --max-time 2 "$URL" || die "server did not come up on $PORT"

echo "serve-static: $URL  (pid $SERVER_PID)"
echo "serve-static: stop with  $(basename "${BASH_SOURCE[0]}") --stop"
[[ "$OPEN" == 1 ]] && { command -v open >/dev/null && open "$URL"; }
exit 0

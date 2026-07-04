#!/usr/bin/env bash
set -euo pipefail

target="${1:-master}"
roadmap="docs/roadmap.md"

echo "weft-review: session delta against ${target}"
git log --oneline "${target}..HEAD" | sed 's/^/  /' || true

if ! grep -Eiq 'warp|weft|workflow' "$roadmap"; then
  echo "weft-review: add at least one durable warp/weft workflow candidate to ${roadmap}" >&2
  exit 1
fi

echo "weft-review: workflow candidate captured in ${roadmap}"

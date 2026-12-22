#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
work="$(mktemp -d "${TMPDIR:?set TMPDIR}/sequelize-packed-types.XXXXXXXX")"
trap 'rm -rf "$work"' EXIT
npm pack --ignore-scripts --pack-destination "$work" --prefix "$root" >/dev/null
cd "$work"
npm init -y >/dev/null
npm pkg set type=module >/dev/null
npm install --ignore-scripts --no-audit --no-fund "$work"/*.tgz typescript@5.9.3 >/dev/null
cp "$root/tests/packed-types/consumer.ts" .
for mode in NodeNext Bundler; do
  if [[ "$mode" == NodeNext ]]; then module=NodeNext; else module=ESNext; fi
  ./node_modules/.bin/tsc --noEmit --strict --skipLibCheck false --target ES2022 --module "$module" --moduleResolution "$mode" consumer.ts
  echo "$mode packed typecheck passed"
done

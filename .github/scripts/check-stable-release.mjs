import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (name) => JSON.parse(readFileSync(name, 'utf8'));
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const manifest = read('package.json');
const lock = read('package-lock.json');
assert(stable.test(manifest.version), 'stable publication requires a stable manifest version');
assert.equal(lock.version, manifest.version, 'top-level lock version must match the manifest');
assert.equal(lock.packages[''].version, manifest.version, 'root lock version must match the manifest');
for (const kind of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
  const declared = manifest[kind] ?? {};
  assert.deepEqual(lock.packages[''][kind] ?? {}, declared, `root lock ${kind} must match the manifest`);
  for (const [name, spec] of Object.entries(declared)) {
    if (name.startsWith('@fjell/')) assert(stable.test(spec), `${name} requires an exact stable Fjell version`);
  }
}
for (const [where, meta] of Object.entries(lock.packages)) {
  if (!where || meta.dev === true) continue;
  assert(stable.test(meta.version), `${where} must resolve to a stable version`);
  assert(!meta.link && meta.resolved?.startsWith('https://registry.npmjs.org/'), `${where} must resolve from the official registry`);
  assert(typeof meta.integrity === 'string' && /^sha(512|1)-[A-Za-z0-9+/]+=*$/.test(meta.integrity), `${where} requires a registry integrity pin`);
}
console.log('Stable manifest and official npm production lock verified');

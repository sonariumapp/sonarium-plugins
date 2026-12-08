import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const PAYLOAD = join(ROOT, 'plugins.json');
const SIGNATURE = join(ROOT, 'plugins.json.sig');

const PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');
const SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

const keyPath =
  process.env.SONARIUM_REGISTRY_SIGNING_KEY ??
  join(homedir(), '.config', 'sonarium', 'registry-signing-key');

const readSeed = () => {
  const raw = readFileSync(keyPath, 'utf8').trim();
  const seed = Buffer.from(raw, 'hex');
  if (seed.length !== 32) {
    throw new Error(
      `signing key at ${keyPath} must be a 32-byte hex seed (got ${seed.length} bytes)`,
    );
  }
  return seed;
};

const payload = readFileSync(PAYLOAD);
const seed = readSeed();
const privateKey = createPrivateKey({
  key: Buffer.concat([PKCS8_PREFIX, seed]),
  format: 'der',
  type: 'pkcs8',
});
const spki = createPublicKey(privateKey).export({ format: 'der', type: 'spki' });
const publicKey = Buffer.from(spki.subarray(spki.length - 32)).toString('hex');
const signature = sign(null, payload, privateKey).toString('hex');
const sha256 = createHash('sha256').update(payload).digest('hex');

const record = {
  algorithm: 'ed25519',
  keyId: createHash('sha256').update(publicKey).digest('hex').slice(0, 16),
  publicKey,
  sha256,
  signature,
};

writeFileSync(SIGNATURE, JSON.stringify(record, null, 2) + '\n');
console.log(`signed plugins.json with ${record.keyId} (${sha256})`);

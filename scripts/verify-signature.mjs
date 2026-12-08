import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const PAYLOAD = join(ROOT, 'plugins.json');
const SIGNATURE = join(ROOT, 'plugins.json.sig');
const PINNED_KEY = join(ROOT, 'registry-signing-key.pub');

const SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

const fail = (message) => {
  console.error(`registry signature check failed: ${message}`);
  process.exit(1);
};

const payload = readFileSync(PAYLOAD);
const record = JSON.parse(readFileSync(SIGNATURE, 'utf8'));
const pinned = readFileSync(PINNED_KEY, 'utf8').trim();
const publicKey = Buffer.from(record.publicKey ?? '', 'hex');
const signature = Buffer.from(record.signature ?? '', 'hex');

if (record.algorithm !== 'ed25519') fail('algorithm must be ed25519');
if (publicKey.length !== 32) fail('public key must be 32 bytes');
if (signature.length !== 64) fail('signature must be 64 bytes');
if (record.publicKey !== pinned) fail('signature key does not match the pinned key');

const sha256 = createHash('sha256').update(payload).digest('hex');
if (record.sha256 !== sha256) fail(`payload sha256 is ${sha256}, not ${record.sha256}`);

const key = createPublicKey({
  key: Buffer.concat([SPKI_PREFIX, publicKey]),
  format: 'der',
  type: 'spki',
});
if (!verify(null, payload, key, signature)) fail('signature is invalid');

console.log(`registry signature ok: ${record.keyId} (${sha256})`);

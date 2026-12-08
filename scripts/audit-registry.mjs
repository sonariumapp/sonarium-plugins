#!/usr/bin/env node

/**
 * Audit the curated registry: duplicate ids, required fields, icon responses
 * and every pinned sha256 against the release asset it points at.
 *
 *   node scripts/audit-registry.mjs [--skip-icons] [--skip-hashes]
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const registry = JSON.parse(readFileSync(join(ROOT, 'plugins.json'), 'utf8'));
const args = new Set(process.argv.slice(2));
const skipIcons = args.has('--skip-icons');
const skipHashes = args.has('--skip-hashes');

const REQUIRED = [
  'id',
  'name',
  'description',
  'author',
  'repo',
  'category',
  'version',
  'downloadUrl',
  'sha256',
  'icon',
];

const failures = [];
const fail = (message) => failures.push(message);

const ids = new Set();
for (const plugin of registry.plugins) {
  for (const field of REQUIRED) {
    if (!plugin[field]) {
      fail(`${plugin.id ?? '<no id>'}: missing ${field}`);
    }
  }
  if (ids.has(plugin.id)) {
    fail(`${plugin.id}: duplicate id`);
  }
  ids.add(plugin.id);
  if (!/^[0-9a-f]{64}$/.test(plugin.sha256 ?? '')) {
    fail(`${plugin.id}: sha256 is not 64 hex characters`);
  }
  if (!Array.isArray(plugin.platforms) || plugin.platforms.length === 0) {
    fail(`${plugin.id}: missing platforms`);
  }
}

const checkIcon = async (plugin) => {
  const url = plugin.icon?.link;
  if (!url) {
    return;
  }
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'sonarium-registry-audit' },
      signal: AbortSignal.timeout(20000),
    });
    const type = response.headers.get('content-type') ?? '';
    if (!response.ok) {
      fail(`${plugin.id}: icon HTTP ${response.status}`);
    } else if (!type.startsWith('image/') && !type.includes('svg')) {
      fail(`${plugin.id}: icon content-type ${type || 'unknown'}`);
    }
  } catch (error) {
    fail(`${plugin.id}: icon fetch failed (${error.message})`);
  }
};

const checkHash = async (plugin) => {
  try {
    const response = await fetch(plugin.downloadUrl, {
      headers: { 'User-Agent': 'sonarium-registry-audit' },
      signal: AbortSignal.timeout(120000),
    });
    if (!response.ok) {
      fail(`${plugin.id}: download HTTP ${response.status}`);
      return;
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    const actual = createHash('sha256').update(bytes).digest('hex');
    if (actual !== plugin.sha256) {
      fail(`${plugin.id}: sha256 mismatch ${actual.slice(0, 12)}`);
    }
  } catch (error) {
    fail(`${plugin.id}: download failed (${error.message})`);
  }
};

const run = async () => {
  if (!skipIcons) {
    await Promise.all(registry.plugins.map(checkIcon));
  }
  if (!skipHashes) {
    // Keep the release hosts under a small concurrency cap.
    const queue = [...registry.plugins];
    const workers = Array.from({ length: 3 }, async () => {
      while (queue.length > 0) {
        const plugin = queue.shift();
        if (plugin) {
          await checkHash(plugin);
        }
      }
    });
    await Promise.all(workers);
  }

  if (failures.length > 0) {
    console.error(`registry audit failed (${failures.length}):`);
    for (const failure of failures) {
      console.error(`  ${failure}`);
    }
    process.exit(1);
  }
  console.log(
    `registry audit passed: ${registry.plugins.length} plugins, ` +
      `icons ${skipIcons ? 'skipped' : 'ok'}, hashes ${
        skipHashes ? 'skipped' : 'ok'
      }`,
  );
};

run().catch((error) => {
  console.error(error);
  process.exit(1);
});

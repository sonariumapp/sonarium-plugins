#!/usr/bin/env node
/**
 * sync bot: keep sonarium-plugins tracking upstream nuclear's plugin registry.
 *
 * sources:
 *   1. upstream nuclear registry (source of truth for upstream plugins)
 *   2. builtins.json  — plugins bundled inside the sonarium app itself
 *   3. sonarium-overrides.json — ignore/patch/add
 *
 * output: plugins.json in the app's marketplace schema.
 *
 * the sonarium registry only ships mobile-capable plugins. desktop-only
 * plugins (floating mini player, desktop media session) and the desktop
 * lyric overlay are ignored in sonarium-overrides.json, and every remaining
 * entry is marked desktop + android.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

const UPSTREAM_RAW =
  'https://raw.githubusercontent.com/NuclearPlayer/plugin-registry/master/plugins.json';
const COMMUNITY_RAW =
  'https://raw.githubusercontent.com/sonariumapp/sonarium-community-plugins/main/community-plugins.json';
const LOCAL = path.join(root, 'plugins.json');
const BUILTINS = path.join(root, 'builtins.json');
const OVERRIDES = path.join(root, 'sonarium-overrides.json');

const localRegistry = JSON.parse(fs.readFileSync(LOCAL, 'utf8'));
const builtins = fs.existsSync(BUILTINS)
  ? JSON.parse(fs.readFileSync(BUILTINS, 'utf8'))
  : { plugins: [] };
const overrides = fs.existsSync(OVERRIDES)
  ? JSON.parse(fs.readFileSync(OVERRIDES, 'utf8'))
  : { ignore: [], patch: {}, add: [] };

const required = (p) =>
  p &&
  typeof p.id === 'string' &&
  typeof p.name === 'string' &&
  typeof p.author === 'string' &&
  typeof p.repo === 'string' &&
  /^[^/]+\/[^/]+$/.test(p.repo) &&
  typeof p.addedAt === 'string';

const fetchCommunity = async () => {
  try {
    const res = await fetch(`${COMMUNITY_RAW}?t=${Date.now()}`, {
      headers: { 'User-Agent': 'sonarium-plugins-sync' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      console.warn(`community registry unavailable: HTTP ${res.status}`);
      return { plugins: [] };
    }
    const registry = await res.json();
    return Array.isArray(registry.plugins) ? registry : { plugins: [] };
  } catch (error) {
    console.warn(`community registry unavailable: ${error.message}`);
    return { plugins: [] };
  }
};

const fetchUpstream = async () => {
  const res = await fetch(`${UPSTREAM_RAW}?t=${Date.now()}`, {
    headers: { 'User-Agent': 'sonarium-plugins-sync' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`upstream fetch failed: HTTP ${res.status}`);
  }
  const registry = await res.json();
  if (!Array.isArray(registry.plugins)) {
    throw new Error('upstream payload has no plugins array');
  }
  return registry;
};

const applyOverride = (plugin) => {
  const patch = overrides.patch?.[plugin.id];
  return patch ? { ...plugin, ...patch } : plugin;
};

// mobile-capable by default: this registry only ships plugins that work in
// the Android app, so every entry advertises android support
const withDefaultPlatforms = (plugin) =>
  Array.isArray(plugin.platforms) && plugin.platforms.length > 0
    ? plugin
    : { ...plugin, platforms: ['desktop', 'android'] };

const run = async () => {
  const [upstream, community] = await Promise.all([
    fetchUpstream(),
    fetchCommunity(),
  ]);
  const upstreamIds = new Set(upstream.plugins.map((p) => p.id));

  const ignored = new Set(overrides.ignore ?? []);
  const upstreamPlugins = upstream.plugins
    .filter((p) => !ignored.has(p.id))
    .map(applyOverride)
    .filter((p) => required(p) || (console.warn(`skip invalid: ${p.id}`), false));

  const localOnly = (localRegistry.plugins ?? [])
    .filter((p) => !upstreamIds.has(p.id) && !ignored.has(p.id))
    .map(applyOverride);
  const builtinEntries = (builtins.plugins ?? []).map(applyOverride);
  const communityPlugins = (community.plugins ?? [])
    .filter((p) => !ignored.has(p.id))
    .map(applyOverride)
    .filter((p) => required(p) || (console.warn(`skip invalid community plugin: ${p.id}`), false))
    .map(withDefaultPlatforms);

  // builtins win over upstream, upstream wins over community
  const seen = new Set();
  const plugins = [
    ...builtinEntries,
    ...upstreamPlugins,
    ...communityPlugins,
    ...localOnly,
  ]
    .filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    })
    .map(withDefaultPlatforms);

  const out = {
    $schema: './schema/plugins.schema.json',
    version: 1,
    plugins,
  };

  const before = fs.readFileSync(LOCAL, 'utf8');
  const after = `${JSON.stringify(out, null, 2)}\n`;
  if (before === after) {
    console.log(`no changes: ${plugins.length} plugins`);
    return;
  }
  fs.writeFileSync(LOCAL, after);
  console.log(`updated plugins.json: ${plugins.length} plugins`);
};

run().catch((err) => {
  console.error(`sync failed: ${err?.message ?? err}`);
  process.exit(1);
});

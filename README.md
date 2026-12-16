# sonarium-plugins

the plugin registry for the sonarium android app. the app reads signed
`plugins.json` + `plugins.json.sig` from git.cafe first, with raw github as the
fallback.

what's in it
- builtins.json — first-party entries merged first. they are not hardcoded in the app and are auto-updated from this registry
- upstream nuclear plugins — synced every 6 hours from NuclearPlayer/plugin-registry by the sync bot
- sonarium-overrides.json — ignore/patch/add control for the sync bot

the app points here, not at upstream. we control what ships.

## how updates work
1. `node scripts/sync.mjs` merges upstream + builtins + overrides into plugins.json
2. `node scripts/sign-registry.mjs` signs the exact bytes into `plugins.json.sig`
3. the workflow validates the schema, checks the signature and commits changes
4. the app's marketplace fetches the new list on next launch
5. built-in plugins get their updates from their own release urls, auto-applied

## signing

the app pins the ed25519 public key in
`packages/player/src/services/plugins/registrySigning.ts` and verifies
`plugins.json` before trusting any download url or hash. the private seed is
not in this repo; it lives at `~/.config/sonarium/registry-signing-key` on the
maintainer machine and can be overridden with
`SONARIUM_REGISTRY_SIGNING_KEY`.

```sh
node scripts/sign-registry.mjs
node scripts/verify-signature.mjs
```

every change to `plugins.json` must be re-signed. `verify:registry` fails when
the payload, the pinned key or the signature does not match. keep a backup of
the seed: losing it means a new key and a new app release.

## community plugins

community submissions live in
[sonarium-community-plugins](https://git.cafe/sonariumapp/sonarium-community-plugins).
that repo builds the zip, checks the manifest/code and publishes
`community-plugins.json`; this sync merges it into `plugins.json`.

## adding a sonarium plugin
add an entry to builtins.json following the schema in schema/.

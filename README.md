# sonarium-plugins

the plugin registry for the sonarium android app. the app reads
`plugins.json` from here through jsdelivr.

what's in it
- builtins.json — plugins bundled inside the app itself. they show up first in the marketplace and are auto-updated from this registry
- upstream nuclear plugins — synced every 6 hours from NuclearPlayer/plugin-registry by the sync bot
- sonarium-overrides.json — ignore/patch/add control for the sync bot

the app points here, not at upstream. we control what ships.

## how updates work
1. `node scripts/sync.mjs` merges upstream + builtins + overrides into plugins.json
2. the workflow validates the schema shape and commits changes
3. the app's marketplace fetches the new list on next launch
4. built-in plugins get their updates from their own release urls, auto-applied

## community plugins

community submissions live in
[sonarium-community-plugins](https://github.com/sonariumapp/sonarium-community-plugins).
that repo builds the zip, checks the manifest/code and publishes
`community-plugins.json`; this sync merges it into `plugins.json`.

## adding a sonarium plugin
add an entry to builtins.json following the schema in schema/.

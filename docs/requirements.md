# Plugin Requirements

Your plugin must meet these requirements to be accepted into the registry.

## package.json

Your plugin's `package.json` must include these fields:

| Field         | Required | Description                                    |
| ------------- | -------- | ---------------------------------------------- |
| `name`        | Yes      | Plugin identifier (lowercase, hyphens allowed) |
| `version`     | Yes      | Semver version (e.g., `1.0.0`)                 |
| `description` | Yes      | Short description                              |
| `author`      | Yes      | Your name or GitHub username                   |
| `main`        | Yes      | Entry point (e.g., `dist/index.js`)            |
| `nuclear`     | Yes      | Nuclear-specific configuration (see below)     |

### The `nuclear` Field

```json
{
  "nuclear": {
    "displayName": "Discogs Plugin",
    "category": "metadata",
    "icon": {
      "type": "link",
      "link": "https://example.com/icon.png"
    },
    "permissions": ["network", "storage"]
  }
}
```

| Property      | Required | Description                                                                |
| ------------- | -------- | -------------------------------------------------------------------------- |
| `displayName` | No       | Human-readable name shown to users. Falls back to `name` if not set        |
| `category`    | Yes      | One of: `streaming`, `metadata`, `lyrics`, `scrobbling`, `ui`, `other`     |
| `icon`        | No       | Plugin icon. Currently only `{"type": "link", "link": "url"}` is supported |
| `permissions` | No       | Capabilities the plugin requests; enforced by Sonarium from 1.0.5         |

### Permissions

`nuclear.permissions` is enforced by the Sonarium host, not informational:

- `network` or `network:*` allows unrestricted `api.Http.fetch`.
- `network:api.example.com,*.cover.example` scopes network access to those
  hosts. Loopback is always allowed for the local stream server; ports are
  ignored.
- Domain grants: `library`, `history`, `favorites`, `playlists`, `downloads`,
  `storage`, `credentials`, `shell`. `history:read` is treated as `history`.
- An empty or missing list is legacy full access for existing registry plugins
  that serialize `"permissions": []`, with a warning logged.
- New plugins should declare only the capabilities they use, or `["none"]` to
  opt into default-deny.

`api.Ytdlp` needs unrestricted `network`. Unknown permissions are ignored for
grants and reported as manifest warnings.

The registry entry can declare the same `icon` shape. The app prefers the
registry icon over the manifest icon, so a curated URL can fix an icon without
a new plugin release. Keep `nuclear.icon` in `package.json` as the fallback for
dev installs and older clients.

### Example package.json

```json
{
  "name": "discogs-metadata",
  "version": "1.0.0",
  "description": "Fetch album and artist metadata from Discogs",
  "author": "nukeop",
  "license": "MIT",
  "main": "dist/index.js",
  "nuclear": {
    "displayName": "Discogs Metadata",
    "category": "metadata"
  }
}
```

## GitHub Release

Your repository must have at least one GitHub Release that:

1. Uses a semver tag (e.g., `v1.0.0`, `v2.1.3`)
2. Contains a `plugin.zip` asset

### plugin.zip Structure

The zip file should contain your built plugin at the root level:

```
plugin.zip
├── index.js        # Your main entry point
├── package.json    # Plugin metadata
└── ...             # Any other files your plugin needs
```

## Security Scan

The registry scans your plugin before it publishes it. The scan examines the latest release when you submit the plugin, and each new release after that.

The scan holds a release when it finds one of these:

- A binary file in `plugin.zip`. All files in the zip must be text files, for example JavaScript, TypeScript, JSON, or Markdown.
- An HTTP request that does not use `api.Http.fetch`, for example the global `fetch`, `XMLHttpRequest`, or an HTTP library.
- Malicious behavior, spyware, etc.

Users do not get a held release. The maintainer examines it manually.

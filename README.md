# Markdown Link Sentinel

Markdown Link Sentinel scans Markdown files for broken local links, missing
heading anchors, bad image paths, and optionally unreachable external URLs.

It is designed for READMEs, docs folders, changelogs, and small documentation
sites where maintainers want a quick CI-friendly check.

## Features

- Recursively scans Markdown files.
- Verifies relative file links and image paths.
- Verifies GitHub-style heading anchors.
- Supports optional external URL checks.
- Prints a readable report or JSON for automation.

## Install

```sh
npm install -g @tipusultan287/markdown-link-sentinel
```

Or run from source:

```sh
npm install
npm run build
node dist/cli.js .
```

## Usage

```sh
md-link-sentinel
md-link-sentinel docs
md-link-sentinel --external
md-link-sentinel --json
```

## Exit Codes

- `0`: no broken links found.
- `1`: broken links found.
- `2`: invalid usage.

## Development

```sh
npm install
npm test
```

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

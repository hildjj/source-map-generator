<!-- START doctoc generated TOC please keep comment here to allow auto update -->
<!-- DON'T EDIT THIS SECTION, INSTEAD RE-RUN doctoc TO UPDATE -->

- [Contributing](#contributing)
  - [Reviewing upstream changes](#reviewing-upstream-changes)

<!-- END doctoc generated TOC please keep comment here to allow auto update -->

# Contributing

For most things, please contribute to the [upstream repository](https://github.com/mozilla/source-map).

Only ping here if there is something in that repo that hasn't been pulled into
this fork yet.

## Reviewing upstream changes

Use Node.js 22.12 or newer and a local clone of Mozilla's source-map with
full history. `pnpm check` looks in `../../track/source-map`. To use another
checkout, append `--source /path/to/source-map` to the commands below.

The initial `sync.json` baseline uses upstream master at `4e304db`, the
revision available when this fork last synced in `92e7715`. It tracks the
entry point, declarations, library files and tests shared with upstream.

1. Run `pnpm check` to list changes. Exit code 1 means changes are pending.
2. Inspect `pnpm check --diff` and preview merges with `pnpm check --review`.
3. Commit or stash local edits before running
   `pnpm check --apply lib/source-map-generator.js`.
4. Resolve conflicts, preserve generator-only behavior and run `pnpm build`.
5. Run `pnpm check --update lib/source-map-generator.js` to record the
   reviewed upstream version. Commit `sync.json` with the local changes.

Omitting paths selects all tracked files. Use `pnpm format:check` for
Prettier without an upstream checkout.

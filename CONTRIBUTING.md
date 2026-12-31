# Contributing

## Prerequisites

- Node.js 26 or newer
- pnpm 12 or newer

## Setup

```bash
pnpm install
pnpm verify:pr
```

`pnpm install` runs the build through the `prepare` script. Use
`pnpm install --ignore-scripts` only when you intentionally want to skip it.

## Checks

| Command | Scope | Budget |
| --- | --- | --- |
| `pnpm typecheck` | Source, tests, and console | — |
| `pnpm lint` | Oxlint | — |
| `pnpm knip` | Unused files, exports, and dependencies | — |
| `pnpm format:check` | Oxfmt | — |
| `pnpm test:fast` | Module, adapter micro-fixture, core, and fake-index MCP classes | 10 s |
| `pnpm test:typescript` | TypeScript adapter and reference-corpus classes | 15 s |
| `pnpm test:mcp` | MCP protocol class | 15 s |
| `pnpm test:system` | Built-process deterministic system class | 60 s |
| `pnpm qualify:typescript:fixture` | Self-contained TypeScript language-service gate | — |
| `pnpm test` | Complete Vitest suite with coverage | — |
| `pnpm verify` | All of the above static checks and the complete Vitest suite | — |
| `pnpm verify:pr` | Single PR gate: one build, `pnpm verify`, then fixture qualification | 2 min |

The budgeted commands fail when their measured wall-clock time exceeds the budget.
Those budgets are reference-machine measurements. A runner that is not the reference
machine declares its own wall-clock budget in `CODE_INDEX_TEST_BUDGET_MS`; the hosted
pull-request runner does this and is documented in
[Verification workflows](.github/workflows/README.md). `pnpm verify:pr` is the only
pull-request gate; do not run its build, verification, or qualification steps separately
in CI. Nightly and stable/release checks are documented beside their workflows in
[Verification workflows](.github/workflows/README.md); they never enter the pull-request
gate.

Fix the underlying code when a check fails. Do not disable, exclude, or relax a
rule. Configuration changes require explicit review and must not weaken a rule.

## Repository layout

All authored executable source lives under `src/`:

```text
src/core/        language-neutral indexing machinery
src/adapters/    fact producers (TypeScript and static Oracle)
src/resolvers/   reserved cross-adapter resolver boundary
src/transports/  MCP, CLI, and loopback console surfaces
src/ui/          browser console application
src/entries/     executable composition roots
```

See [Architecture](./documentation/architecture.md) for the responsibility
boundaries.

## Design rules

- The core is language-neutral. It must not learn about TypeScript, a specific
  package manager, or a version-control system.
- Compiler objects stay inside an extractor adapter.
- Extractor output is plain, serializable data.
- Persisted paths are workspace-relative POSIX paths.
- Tool responses are bounded; source reads verify freshness before returning.
- Stdout belongs to the MCP transport. Diagnostics use stderr.
- A failed build never replaces the published generation.

## Adding an adapter

1. Implement the interface in `src/adapters/types.ts`.
2. Place source-language implementations under `src/adapters/<language>/`.
   Planned metadata and routing adapters live under `src/adapters/oracle/` and
   `src/adapters/ords/`.
3. Emit files, declarations, occurrences, dependency edges, diagnostics, and
   source ranges as language-neutral facts.
4. Register the adapter in `src/adapters/registry.ts`.
5. Add fixtures and tests that exercise scanning, extraction, and stale-file
   rejection.
6. Document current behavior and limitations in
   `documentation/architecture.md`; update `README.md` when usage changes.

Do not add a language-specific branch to the core.

## Tests

Tests use temporary workspaces and temporary SQLite files. Never point a test at
a real checkout. Keep test output quiet.

Test fixture manifests and lockfiles use the `.fixture` suffix, such as
`package.json.fixture` or `pnpm-lock.yaml.fixture`. Copy fixtures with
`test/helpers/fixtureFiles.ts`; it materializes templates inside the temporary
workspace and rejects raw manifests or lockfiles in `test/fixtures/`, so workspace
tools do not treat fixtures as maintained projects. Reviewed evaluation fixtures
under `evaluation/fixtures/` remain real inputs and are not materialized this way;
omit a fixture manifest that declares no dependencies or package behavior, so the
fixture inherits the repository manifest's module settings.

## Dogfooding

This repository registers its own MCP server in `.opencode/opencode.jsonc`. The
entry runs `node dist/mcp.mjs` from the repository root, so the server and the
workspace it indexes are the same checkout. `pnpm install` builds `dist/` through
the `prepare` script; after `pnpm install --ignore-scripts`, run `pnpm build`
before starting a session.

After changing server code, rebuild and reconnect the server. A running MCP
process keeps the bundle it started with:

```bash
pnpm build
```

Use the index first for symbol-level work: `find_symbol` to locate a declaration,
`outline` for a known file, `find_references` before editing shared code,
`find_dependencies` for target usage or dependency impact, and `read_symbol` for the
smallest useful source range. Continue with ordinary repository tools for literal
strings, documentation, configuration keys, and concepts without a known symbol.

Review the local analytics weekly:

```bash
node dist/cli.mjs analytics --since 7d
```

Analytics capture tool names, durations, bytes, truncation, freshness, stable
error codes, builds, and watcher timing. They deliberately exclude queries,
symbols, source, and paths, so record friction separately: which tool the agent
chose, whether the result answered the question, the fallback used, and the
reproducible failure.

Tool-call counts do not measure adoption or benefit. MCP cannot observe fallback
tools or model turns; use the [evaluation harness](./evaluation/README.md) for
correctness, token, and latency claims.

## Commits and releases

- Keep history linear and readable.
- A release is an immutable tag (`v0.1.0`). Never move or rewrite a published
  tag.
- No npm publication. Consumers pin a GitHub tag.
- Update `CHANGELOG.md` before tagging.

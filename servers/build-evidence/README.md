# kk-mcp-build-evidence

Runs only named, immutable verification profiles and persists structured failures, bounded output,
history, comparisons, and captured artifacts. Arbitrary client-supplied commands are not accepted.

## Compare two builds locally

Use Node 24, Git and Bun 1.4. From the repository root, run `bun install --frozen-lockfile` and `bun run build`, then run either command below.

```sh
node examples/compare-builds.ts
bun examples/compare-builds.ts
```

The example creates a temporary Git repository and validates the configuration with `--check-config`. It first checks that a read-only server refuses execution. It then enables execution only for the fixture and requests a fresh plan for each of two fixed Node commands. One succeeds and the other reports a synthetic failure on line 7 of `sample.test.ts`. The comparison must contain exactly one new failure. The demo removes its temporary repository and state on exit.

Keep `capabilities.buildEvidence.run` disabled on an inspection-only client. For your own project, review each profile locally before enabling execution. A client supplies the profile ID and the resulting plan ID. It cannot supply a shell command.

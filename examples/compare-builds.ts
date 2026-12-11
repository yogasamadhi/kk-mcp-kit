import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { connectStdio } from "../packages/testkit/src/index.ts";

const cli = path.resolve(import.meta.dirname, "../servers/build-evidence/dist/cli.mjs");
const root = await mkdtemp(path.join(tmpdir(), "evidence-demo-"));
const repository = path.join(root, "fixture");
try {
  await mkdir(repository);
  assert.equal(spawnSync("git", ["init", "-q"], { cwd: repository }).status, 0);
  const configFile = path.join(root, "demo.json");
  const profiles = ["pass", "fail"].map((id) => ({
    id,
    repository: { rootId: "demo", relativePath: "." },
    command: "node",
    args: [
      "-e",
      id === "pass"
        ? "console.error('ok')"
        : "console.error('sample.test.ts:7: error: expected 2');process.exit(1)",
    ],
  }));
  for (const run of [false, true]) {
    await writeFile(
      configFile,
      JSON.stringify({
        version: 1,
        stateDir: path.join(root, "state"),
        roots: [{ id: "demo", path: repository }],
        capabilities: { buildEvidence: { run } },
        servers: { buildEvidence: { profiles } },
      }),
    );
    const args = [cli, "--config", configFile];
    const check = spawnSync(process.execPath, [...args, "--check-config"], { encoding: "utf8" });
    assert.equal(check.status, 0, check.stderr);
    const { client } = await connectStdio(process.execPath, args, root);
    try {
      async function call(name: string, input: Record<string, string>) {
        const result = await client.callTool({ name, arguments: input });
        const envelope = result.structuredContent as {
          ok: boolean;
          data: Record<string, unknown>;
          error?: { code: string };
        };
        assert.ok(envelope, JSON.stringify(result.content));
        if (!run && name === "run_verification") {
          assert.equal(envelope.error?.code, "CAPABILITY_DISABLED");
          console.error("Read-only execution denied");
          return {};
        }
        assert.equal(envelope.ok, true, JSON.stringify(envelope.error));
        return envelope.data;
      }
      const ids: string[] = [];
      for (const profileId of ["pass", "fail"]) {
        const plan = await call("plan_verification", { profileId });
        const result = await call("run_verification", { planId: String(plan.planId) });
        if (!run) break;
        assert.equal(result.status, profileId === "pass" ? "passed" : "failed");
        ids.push(String(result.id));
      }
      if (run) {
        const diff = await call("compare_verification_runs", {
          leftRunId: String(ids[0]),
          rightRunId: String(ids[1]),
        });
        assert.ok(Array.isArray(diff.newlyFailing) && diff.newlyFailing.length === 1);
        console.error(JSON.stringify(diff.newlyFailing));
      }
    } finally {
      await client.close();
    }
  }
} finally {
  await rm(root, { recursive: true, force: true });
}

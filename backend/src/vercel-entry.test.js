import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const backendDirectory = fileURLToPath(new URL("..", import.meta.url));

test("Vercel imports the Express app without opening a persistent listener", () => {
  const result = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      'const { default: app } = await import("./src/server.js"); if (typeof app !== "function") process.exit(1); console.log("serverless app loaded");',
    ],
    {
      cwd: backendDirectory,
      env: { ...process.env, NODE_ENV: "production", VERCEL: "1" },
      encoding: "utf8",
      timeout: 5_000,
    },
  );
  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /serverless app loaded/);
});

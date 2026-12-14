import { cpSync, rmSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const base = "node_modules/@wecom/wecom-openclaw-plugin/dist";
for (const row of readFileSync("release.sha256", "utf8").trim().split("\n")) {
  const [expected, path] = row.split(/\s+/);
  assert.equal(
    createHash("sha256")
      .update(readFileSync(base + "/" + path))
      .digest("hex"),
    expected,
    "Rebase against upstream changes to " + path,
  );
}
rmSync("dist", { recursive: true, force: true });
cpSync(base, "dist", { recursive: true });
for (const row of readFileSync("release.sha256", "utf8").trim().split("\n")) {
  const path = row.split(/\s+/)[1];
  cpSync(path, "dist/" + path);
  execFileSync(process.execPath, ["--check", "dist/" + path], { stdio: "inherit" });
}
execFileSync(process.execPath, ["node_modules/typescript/bin/tsc", "-p", "tsconfig.json"], {
  stdio: "inherit",
});

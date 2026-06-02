import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scan, slugHeading } from "../dist/cli.js";

test("creates GitHub-style heading slugs", () => {
  assert.equal(slugHeading("Install & Run"), "install-run");
  assert.equal(slugHeading("JSON Shape (CLI)"), "json-shape-cli");
});

test("finds missing local files and anchors", async () => {
  const dir = mkdtempSync(join(tmpdir(), "md-link-sentinel-"));
  mkdirSync(join(dir, "docs"));
  writeFileSync(join(dir, "README.md"), [
    "# Project",
    "[good](docs/guide.md#setup)",
    "[bad file](docs/missing.md)",
    "[bad anchor](docs/guide.md#nope)"
  ].join("\n"));
  writeFileSync(join(dir, "docs", "guide.md"), "# Setup\n");

  const findings = await scan({ root: dir, external: false });
  assert.equal(findings.length, 2);
  assert.equal(findings[0].reason, "target file does not exist");
  assert.equal(findings[1].reason, "heading anchor does not exist");
});

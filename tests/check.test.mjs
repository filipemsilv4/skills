import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function cloneRepoToTemp(t) {
  const dir = mkdtempSync(join(tmpdir(), "skills-check-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const name of ["scripts", "skills", ".claude-plugin", "README.md", "LICENSE", "package.json"]) {
    cpSync(join(repoRoot, name), join(dir, name), { recursive: true });
  }
  symlinkSync(join(repoRoot, "node_modules"), join(dir, "node_modules"));
  return dir;
}

function runCheck(cwd) {
  try {
    const stdout = execFileSync(process.execPath, [join(cwd, "scripts/check.mjs")], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { status: 0, stdout, stderr: "" };
  } catch (error) {
    return {
      status: error.status ?? 1,
      stdout: error.stdout?.toString() ?? "",
      stderr: error.stderr?.toString() ?? "",
    };
  }
}

test("check.mjs passes on the repository itself", () => {
  const res = runCheck(repoRoot);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /all checks passed/);
});

test("check.mjs rejects unquoted colon in YAML frontmatter", (t) => {
  const dir = cloneRepoToTemp(t);
  writeFileSync(
    join(dir, "skills/council/SKILL.md"),
    "---\nname: council\ndescription: Run council: unquoted colon\ndisable-model-invocation: true\n---\n# Council\n",
  );
  const res = runCheck(dir);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /skills\/council\/SKILL\.md/);
});

test("check.mjs rejects links escaping a skill folder", (t) => {
  const dir = cloneRepoToTemp(t);
  writeFileSync(
    join(dir, "skills/ship-pr/SKILL.md"),
    "---\nname: ship-pr\ndescription: Ship PRs safely.\n---\nSee [other](../council/SKILL.md).\n",
  );
  const res = runCheck(dir);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /escapes skill folder/);
});

test("check.mjs rejects SKILL.md and openai.yaml invocation parity mismatch", (t) => {
  const dir = cloneRepoToTemp(t);
  writeFileSync(
    join(dir, "skills/council/agents/openai.yaml"),
    'interface:\n  display_name: "Council"\n  short_description: "Council"\n',
  );
  const res = runCheck(dir);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /invocation parity mismatch/);
});

test("check.mjs rejects external npm imports inside skills/ scripts", (t) => {
  const dir = cloneRepoToTemp(t);
  mkdirSync(join(dir, "skills/ship-pr/scripts"), { recursive: true });
  writeFileSync(
    join(dir, "skills/ship-pr/scripts/helper.mjs"),
    'import { z } from "zod";\nconsole.log(z);\n',
  );
  const res = runCheck(dir);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /imports external package "zod"/);
});

test("check.mjs rejects root CLAUDE.md and absolute home paths", (t) => {
  const dir = cloneRepoToTemp(t);
  writeFileSync(join(dir, "CLAUDE.md"), "# Not allowed\n");
  writeFileSync(
    join(dir, "skills/write-skill/references/prose.md"),
    `# Prose\nSee ${["", "Users", "alice", "notes.md"].join("/")}\n`,
  );
  const res = runCheck(dir);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /CLAUDE\.md/);
  assert.match(res.stderr, /absolute machine home path/);
});

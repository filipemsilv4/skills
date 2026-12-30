import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseDocument } from "yaml";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const skillsRoot = join(root, "skills");
const failures = [];

function fail(message) {
  failures.push(message);
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const full = join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      fail(`${relative(root, full)}: symlinks are forbidden (unsupported by some plugin installers)`);
      continue;
    }
    if (entry.isDirectory()) {
      walk(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

function slugifyHeading(text) {
  return text
    .trim()
    .toLowerCase()
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

function collectAnchors(markdown) {
  const counts = new Map();
  const anchors = new Set();
  let inFence = false;
  for (const line of markdown.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^#{1,6}\s+(.+?)\s*#*$/.exec(line);
    if (!match) continue;
    const base = slugifyHeading(match[1]);
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    anchors.add(seen === 0 ? base : `${base}-${seen}`);
  }
  return anchors;
}

function stripFencesAndInlineCode(markdown) {
  const out = [];
  let inFence = false;
  for (const line of markdown.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (!inFence) out.push(line.replace(/`[^`]*`/g, ""));
  }
  return out.join("\n");
}

function parseStrictYaml(source, label) {
  const doc = parseDocument(source, { strict: true, uniqueKeys: true });
  if (doc.errors.length > 0) {
    fail(`${label}: ${doc.errors[0].message.split("\n")[0]}`);
    return null;
  }
  return doc.toJS();
}

// 1. Forbidden root CLAUDE.md
if (existsSync(join(root, "CLAUDE.md"))) {
  fail("CLAUDE.md at repository root fails strict plugin validation; use AGENTS.md instead");
}

// 2. Discover flat skills/<name>/ directories
const skillDirs = readdirSync(skillsRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

if (skillDirs.length === 0) {
  fail("skills/: no skill directories found");
}

const skillMeta = new Map();

for (const dirName of skillDirs) {
  const skillDir = join(skillsRoot, dirName);
  const skillFile = join(skillDir, "SKILL.md");
  const relSkillFile = relative(root, skillFile);

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(dirName) || dirName.length > 64) {
    fail(`skills/${dirName}: directory name must be kebab-case and <= 64 chars`);
  }

  if (!existsSync(skillFile)) {
    fail(`${relSkillFile}: missing SKILL.md`);
    continue;
  }

  const content = readFileSync(skillFile, "utf8");
  const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fmMatch) {
    fail(`${relSkillFile}: missing YAML frontmatter block`);
    continue;
  }

  const fm = parseStrictYaml(fmMatch[1], relSkillFile);
  if (!fm || typeof fm !== "object") continue;

  if (typeof fm.name !== "string" || fm.name.trim() === "") {
    fail(`${relSkillFile}: missing string \`name\``);
  } else if (fm.name !== dirName) {
    fail(`${relSkillFile}: frontmatter \`name\` (${fm.name}) must match directory (${dirName})`);
  }

  if (typeof fm.description !== "string" || fm.description.trim() === "") {
    fail(`${relSkillFile}: missing string \`description\``);
  } else if (fm.description.length > 1024) {
    fail(`${relSkillFile}: \`description\` exceeds 1024 chars (${fm.description.length})`);
  }

  const userOnly = fm["disable-model-invocation"] === true;
  if (
    fm["disable-model-invocation"] !== undefined &&
    typeof fm["disable-model-invocation"] !== "boolean"
  ) {
    fail(`${relSkillFile}: \`disable-model-invocation\` must be a boolean`);
  }

  // Validate agents/openai.yaml parity
  const openaiFile = join(skillDir, "agents", "openai.yaml");
  const relOpenaiFile = relative(root, openaiFile);
  if (!existsSync(openaiFile)) {
    fail(`${relOpenaiFile}: missing agents/openai.yaml`);
  } else {
    const oy = parseStrictYaml(readFileSync(openaiFile, "utf8"), relOpenaiFile);
    if (oy && typeof oy === "object") {
      if (
        typeof oy.interface?.display_name !== "string" ||
        oy.interface.display_name.trim() === ""
      ) {
        fail(`${relOpenaiFile}: missing interface.display_name`);
      }
      if (
        typeof oy.interface?.short_description !== "string" ||
        oy.interface.short_description.trim() === ""
      ) {
        fail(`${relOpenaiFile}: missing interface.short_description`);
      }
      const implicitDisabled = oy.policy?.allow_implicit_invocation === false;
      if (userOnly !== implicitDisabled) {
        fail(
          `${relOpenaiFile}: invocation parity mismatch (SKILL.md disable-model-invocation=${userOnly}, openai.yaml allow_implicit_invocation=${oy.policy?.allow_implicit_invocation})`,
        );
      }
    }
  }

  skillMeta.set(dirName, { userOnly });

  // Validate links and zero external imports inside this skill folder
  const filesInSkill = walk(skillDir);
  for (const file of filesInSkill) {
    const rel = relative(root, file);
    const text = readFileSync(file, "utf8");

    if (file.endsWith(".md")) {
      const stripped = stripFencesAndInlineCode(text);
      const linkRe = /!?\[[^\]]*\]\(([^)]+)\)/g;
      for (const m of stripped.matchAll(linkRe)) {
        const rawTarget = m[1].trim().split(/\s+/)[0];
        if (
          rawTarget.startsWith("http://") ||
          rawTarget.startsWith("https://") ||
          rawTarget.startsWith("mailto:")
        ) {
          continue;
        }
        const [pathPart, hashPart] = rawTarget.split("#");
        const targetFile = pathPart ? resolve(dirname(file), pathPart) : file;
        const relToSkill = relative(skillDir, targetFile);
        if (relToSkill.startsWith("..") || relToSkill.startsWith(sep)) {
          fail(
            `${rel}: link "${rawTarget}" escapes skill folder skills/${dirName}/`,
          );
          continue;
        }
        if (!existsSync(targetFile)) {
          fail(`${rel}: broken relative link "${rawTarget}"`);
          continue;
        }
        if (hashPart && statSync(targetFile).isFile() && targetFile.endsWith(".md")) {
          const anchors = collectAnchors(readFileSync(targetFile, "utf8"));
          if (!anchors.has(hashPart)) {
            fail(`${rel}: broken anchor "#${hashPart}" in "${rawTarget}"`);
          }
        }
      }
    }

    if (file.endsWith(".mjs") || file.endsWith(".js")) {
      for (const m of text.matchAll(/(?:import|from)\s+["']([^"']+)["']/g)) {
        const spec = m[1];
        if (!spec.startsWith("node:") && !spec.startsWith("./") && !spec.startsWith("../")) {
          fail(`${rel}: runtime skill script imports external package "${spec}" (must use Node built-ins only)`);
        }
      }
    }
  }
}

// 3. Validate .claude-plugin/plugin.json and marketplace.json
const pluginPath = join(root, ".claude-plugin", "plugin.json");
const marketplacePath = join(root, ".claude-plugin", "marketplace.json");

if (!existsSync(pluginPath)) {
  fail(".claude-plugin/plugin.json: missing");
} else {
  const plugin = JSON.parse(readFileSync(pluginPath, "utf8"));
  if (typeof plugin.version !== "string" || !/^\d+\.\d+\.\d+/.test(plugin.version)) {
    fail(".claude-plugin/plugin.json: missing semver `version`");
  }
  const declared = Array.isArray(plugin.skills) ? [...plugin.skills].sort() : [];
  const expected = skillDirs.map((name) => `./skills/${name}`);
  if (JSON.stringify(declared) !== JSON.stringify(expected)) {
    fail(
      `.claude-plugin/plugin.json: skills list mismatch (declared: ${JSON.stringify(declared)}, expected: ${JSON.stringify(expected)})`,
    );
  }
}

if (!existsSync(marketplacePath)) {
  fail(".claude-plugin/marketplace.json: missing");
} else {
  const market = JSON.parse(readFileSync(marketplacePath, "utf8"));
  if (!Array.isArray(market.plugins) || market.plugins.length === 0) {
    fail(".claude-plugin/marketplace.json: missing plugins array");
  }
}

// 4. Validate README.md lists every skill and has valid local links
const readmePath = join(root, "README.md");
if (!existsSync(readmePath)) {
  fail("README.md: missing");
} else {
  const readme = readFileSync(readmePath, "utf8");
  for (const name of skillDirs) {
    if (!readme.includes(`skills/${name}/SKILL.md`)) {
      fail(`README.md: missing link to skills/${name}/SKILL.md`);
    }
  }
  const stripped = stripFencesAndInlineCode(readme);
  for (const m of stripped.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const rawTarget = m[1].trim().split(/\s+/)[0];
    if (rawTarget.startsWith("http://") || rawTarget.startsWith("https://") || rawTarget.startsWith("#")) {
      continue;
    }
    const [pathPart] = rawTarget.split("#");
    const targetFile = resolve(root, pathPart);
    if (!existsSync(targetFile)) {
      fail(`README.md: broken link "${rawTarget}"`);
    }
  }
}

// 5. Generic hygiene across all tracked/repo files: no absolute home paths
const allFiles = walk(root);
const homePathRe = /(?:^|[\s"'`(])\/(?:Users|home)\/[A-Za-z0-9._-]+\//;
for (const file of allFiles) {
  const rel = relative(root, file);
  if (rel === "package-lock.json" || rel === "scripts/check.mjs") continue;
  const text = readFileSync(file, "utf8");
  if (homePathRe.test(text)) {
    fail(`${rel}: contains an absolute machine home path (/Users/... or /home/...)`);
  }
}

if (failures.length > 0) {
  console.error(failures.join("\n"));
  console.error(`\n${failures.length} check failure(s).`);
  process.exit(1);
}

console.log(`Checked ${skillDirs.length} skills (${skillDirs.join(", ")}): all checks passed.`);

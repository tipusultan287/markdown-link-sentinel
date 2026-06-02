#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, normalize, resolve } from "node:path";

type Finding = {
  file: string;
  line: number;
  target: string;
  reason: string;
};

type ScanOptions = {
  root: string;
  external: boolean;
};

const ignoredDirs = new Set([".git", "node_modules", "dist", "coverage", ".next", "vendor"]);

function usage(): string {
  return `Markdown Link Sentinel

Usage:
  md-link-sentinel [path] [--external] [--json]

Options:
  --external    Check external HTTP(S) URLs
  --json        Print machine-readable JSON
  -h, --help    Show help
`;
}

function parseArgs(argv: string[]): { path: string; external: boolean; json: boolean; help: boolean } {
  const parsed = { path: ".", external: false, json: false, help: false };

  for (const arg of argv) {
    if (arg === "--external") parsed.external = true;
    else if (arg === "--json") parsed.json = true;
    else if (arg === "-h" || arg === "--help") parsed.help = true;
    else if (arg.startsWith("-")) throw new Error(`Unknown option: ${arg}`);
    else parsed.path = arg;
  }

  return parsed;
}

function listMarkdownFiles(root: string): string[] {
  const files: string[] = [];
  const visit = (path: string) => {
    const stat = statSync(path);
    if (stat.isDirectory()) {
      if (ignoredDirs.has(path.split(/[\\/]/).at(-1) ?? "")) return;
      for (const entry of readdirSync(path)) visit(join(path, entry));
      return;
    }
    if ([".md", ".markdown", ".mdx"].includes(extname(path).toLowerCase())) files.push(path);
  };

  visit(root);
  return files;
}

export function slugHeading(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[`*_[\]()]/g, "")
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

function anchorsFor(file: string): Set<string> {
  const anchors = new Set<string>();
  const seen = new Map<string, number>();
  const lines = readFileSync(file, "utf8").split(/\r?\n/);

  for (const line of lines) {
    const match = /^(#{1,6})\s+(.+?)\s*$/.exec(line);
    if (!match) continue;
    const base = slugHeading(match[2].replace(/\s+#+$/, ""));
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    anchors.add(count === 0 ? base : `${base}-${count}`);
  }

  return anchors;
}

function extractLinks(markdown: string): Array<{ line: number; target: string }> {
  const links: Array<{ line: number; target: string }> = [];
  const lines = markdown.split(/\r?\n/);
  const pattern = /!?\[[^\]\n]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

  lines.forEach((line, index) => {
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(line)) !== null) {
      links.push({ line: index + 1, target: match[1] });
    }
  });

  return links;
}

function isExternal(target: string): boolean {
  return /^https?:\/\//i.test(target);
}

function isIgnoredTarget(target: string): boolean {
  return target.startsWith("mailto:") || target.startsWith("tel:") || target.startsWith("data:");
}

async function checkExternal(target: string): Promise<boolean> {
  try {
    const response = await fetch(target, { method: "HEAD", redirect: "follow" });
    if (response.ok) return true;
    if (response.status === 405 || response.status === 403) {
      const getResponse = await fetch(target, { method: "GET", redirect: "follow" });
      return getResponse.ok;
    }
    return false;
  } catch {
    return false;
  }
}

export async function scan(options: ScanOptions): Promise<Finding[]> {
  const root = resolve(options.root);
  const markdownFiles = listMarkdownFiles(root);
  const anchorCache = new Map<string, Set<string>>();
  const findings: Finding[] = [];

  for (const file of markdownFiles) {
    const markdown = readFileSync(file, "utf8");
    for (const link of extractLinks(markdown)) {
      const target = decodeURIComponent(link.target);
      if (isIgnoredTarget(target)) continue;

      if (isExternal(target)) {
        if (options.external && !(await checkExternal(target))) {
          findings.push({ file, line: link.line, target, reason: "external URL did not respond successfully" });
        }
        continue;
      }

      const [pathPart = "", rawAnchor] = target.split("#");
      const targetFile = pathPart ? normalize(resolve(dirname(file), pathPart)) : file;
      if (pathPart && !existsSync(targetFile)) {
        findings.push({ file, line: link.line, target, reason: "target file does not exist" });
        continue;
      }

      if (rawAnchor) {
        const anchors = anchorCache.get(targetFile) ?? anchorsFor(targetFile);
        anchorCache.set(targetFile, anchors);
        const anchor = rawAnchor.replace(/^#/, "");
        if (!anchors.has(anchor)) {
          findings.push({ file, line: link.line, target, reason: "heading anchor does not exist" });
        }
      }
    }
  }

  return findings;
}

function printHuman(findings: Finding[]): void {
  if (findings.length === 0) {
    console.log("No broken Markdown links found.");
    return;
  }

  console.log("Broken Markdown links:\n");
  for (const finding of findings) {
    console.log(`${finding.file}:${finding.line} ${finding.target} - ${finding.reason}`);
  }
}

export async function main(argv = process.argv.slice(2)): Promise<number> {
  try {
    const args = parseArgs(argv);
    if (args.help) {
      console.log(usage());
      return 0;
    }

    const findings = await scan({ root: args.path, external: args.external });
    if (args.json) console.log(JSON.stringify({ findings }, null, 2));
    else printHuman(findings);
    return findings.length === 0 ? 0 : 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    console.error(usage());
    return 2;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = await main();
}

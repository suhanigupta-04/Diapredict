import { build } from "vite";
import { readFileSync } from "node:fs";

/**
 * Build the frontend and verify that every utility the design system relies on
 * is actually emitted by Tailwind with a resolvable value.
 *
 * Tailwind v4 tree-shakes theme tokens whose utilities nothing references, so a
 * token only survives once a class that uses it appears in source. This script
 * is the regression guard: it fails if a token is renamed, removed or broken,
 * which would otherwise silently leave unstyled text or invisible borders.
 *
 * Usage: npm run verifycss
 */

const CHECKS = [
  ["text-navy", "color:var(--color-navy)"],
  ["text-muted", "color:var(--color-muted)"],
  ["text-primary", "color:var(--color-primary)"],
  ["text-text", "color:var(--color-text)"],
  ["text-accent", "color:var(--color-accent)"],
  ["text-danger", "color:var(--color-danger)"],
  ["text-success", "color:var(--color-success)"],
  ["bg-primary", "background-color:var(--color-primary)"],
  ["bg-primary-dark", "background-color:var(--color-primary-dark)"],
  ["bg-primary-soft", "background-color:var(--color-primary-soft)"],
  ["bg-surface", "background-color:var(--color-surface)"],
  ["bg-secondary", "background-color:var(--color-secondary)"],
  ["bg-accent", "background-color:var(--color-accent)"],
  ["bg-accent-soft", "background-color:var(--color-accent-soft)"],
  ["bg-danger", "background-color:var(--color-danger)"],
  ["bg-danger-soft", "background-color:var(--color-danger-soft)"],
  ["border-border", "border-color:var(--color-border)"],
  ["border-primary", "border-color:var(--color-primary)"],
  ["border-navy", "border-color:var(--color-navy)"],
  ["border-accent", "border-color:var(--color-accent)"],
  ["border-danger", "border-color:var(--color-danger)"],
  ["border-success", "border-color:var(--color-success)"],
  ["ring-primary", "--tw-ring-color:var(--color-primary)"],
];

const fillPattern = (css) => new RegExp(`\\\\.${css[0]}\\\\b`, "m");

await build({ logLevel: "silent" });

const assets = ["dist/assets"];
const cssFiles = (await import("node:fs")).readdirSync("dist/assets").filter((f) => f.endsWith(".css"));
if (cssFiles.length === 0) {
  console.error("FAIL: no CSS file was emitted into dist/assets");
  process.exit(1);
}
const css = readFileSync(`dist/assets/${cssFiles[0]}`, "utf8");

// Tailwind can split utilities across @media blocks; strip whitespace so
// selectors like `.text-navy{` are still matched.
const stripComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
const blockPattern = /\.([A-Za-z0-9_-]+(?:\\:[^\s{]+)?)\{([^{}]*)\}/g;
const blocks = new Map();
for (const match of stripComments.matchAll(blockPattern)) {
  blocks.set(match[1], match[2]);
}

let failed = 0;
const results = CHECKS.map(([cls, expected]) => {
  const rule = blocks.get(cls);
  // Utilities may also be emitted with a media wrapper or as a plain rule.
  const ok =
    rule !== undefined &&
    (rule.includes(expected) ||
      [...blocks.values()].some((body) => body.includes(expected) && body.includes(cls)));
  if (!ok) failed++;
  return { cls, ok, found: rule ?? null };
});

for (const { cls, ok, found } of results) {
  console.log(`  ${cls.padEnd(20)} ${ok ? "OK" : "MISSING -> " + (found ?? "no rule")}`);
}

// Also confirm the brand SVG assets shipped.
import { existsSync } from "node:fs";
for (const asset of ["icon.svg"]) {
  const ok = existsSync(`dist/${asset}`);
  if (!ok) failed++;
  console.log(`  /${asset.padEnd(20)} ${ok ? "OK" : "MISSING"}`);
}

if (failed > 0) {
  console.error(`\nFAIL: ${failed} of ${CHECKS.length + 1} checks did not produce usable CSS/assets.`);
  process.exit(1);
}
console.log(`\nOK: all ${CHECKS.length + 1} checks passed.`);

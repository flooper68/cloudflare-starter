/** Check a generated project before sharing it with customers. No remote reads or writes. */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { product } from "../packages/ui/src/brand/product";
import { ROOT, readWranglerConfig } from "./lib";
import { productProblems } from "./product-presets";
import { readManifest } from "./starter-strip-lib";

const { values } = parseArgs({ options: { production: { type: "boolean" } } });
const read = (file: string) => readFileSync(join(ROOT, file), "utf8");
const { scripts } = JSON.parse(read("apps/web/package.json"));
const site = /SITE_URL=(\S+)/.exec(scripts["deploy:production"])?.[1] ?? "";
const issues = productProblems(product, values.production ? site : undefined);
const manifest = readManifest(ROOT);
for (const id of ["production-instance", "brand-name"]) {
  if (!manifest.components.some((c) => c.id === id && c.status === "stripped"))
    issues.push(`Run starter:strip for ${id} in your new project.`);
}
if (!product.showcase) {
  for (const file of [
    "apps/web/src/components/site/ProductHeader.astro",
    "apps/web/src/components/site/ProductHome.astro",
    "apps/web/src/components/site/ProductFooter.astro",
  ]) {
    if (!existsSync(join(ROOT, file))) continue;
    if (
      /starter\.flooper\.me|Try the demo|Cloudflare Starter|flooper68\/cloudflare-starter|app\.example\.com/i.test(
        read(file)
      )
    )
      issues.push(`Remove leftover starter identity in ${file}.`);
  }
  const routeFiles = [
    "apps/web/src/components/app/navigation.ts",
    "apps/web/src/components/app/routes.tsx",
  ];
  for (const [id, path] of [
    ["tasks", "/app/tasks"],
    ["developer-demos", "/app/demos"],
    ["container-workflow-demo", "/app/container-demo"],
  ]) {
    if (
      manifest.components.some((c) => c.id === id && c.status === "stripped") &&
      routeFiles.some((file) => read(file).includes(`"${path}"`))
    )
      issues.push(`Remove navigation for stripped component ${id}.`);
  }
  for (const [label, href] of Object.entries(product.links)) {
    if (!href.startsWith("/")) continue;
    const relative = href.split(/[?#]/)[0].replace(/\/$/, "");
    if (
      relative &&
      ![".astro", "/index.astro", ".ts", ""].some(
        (suffix) =>
          existsSync(join(ROOT, "apps/web/src/pages", relative + suffix)) ||
          existsSync(join(ROOT, "apps/web/public", relative + suffix))
      )
    )
      issues.push(`No local page for the ${label} link ${href}.`);
  }
}
if (values.production) {
  const cfg = readWranglerConfig() as {
    env?: { production?: { routes?: { pattern: string }[] } };
  };
  if (
    !cfg.env?.production?.routes?.some(
      (route) => site === `https://${route.pattern}`
    )
  )
    issues.push(
      "Set a production route matching SITE_URL in apps/web/wrangler.jsonc."
    );
}
if (issues.length) {
  for (const issue of issues) console.error(`• ${issue}`);
  process.exitCode = 1;
} else
  console.log(`✓ ${product.name} (${product.preset}) passed product checks`);

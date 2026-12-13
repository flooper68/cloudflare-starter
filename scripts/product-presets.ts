import {
  type ProductPreset,
  parsePreset,
} from "../packages/ui/src/brand/product";
import type { Manifest } from "./starter-strip-lib";

/** Showcase keeps the examples but never inherits the starter's production instance. */
const examples = new Set([
  "home-page-v2",
  "tasks",
  "developer-demos",
  "containers",
  "container-workflow-demo",
  "walkthrough-videos",
]);

export function presetManifest(
  manifest: Manifest,
  preset: ProductPreset
): Manifest {
  return {
    ...manifest,
    components: manifest.components.map((component) =>
      preset === "showcase" && examples.has(component.id)
        ? { ...component, default: false }
        : component
    ),
  };
}

export function projectPreset(requested: string | undefined, previous: string) {
  return parsePreset(
    requested ?? (previous === "showcase" ? "saas" : previous)
  );
}

// Some substitutions also go into text, source files, Markdown and .dev.vars.
export function validProjectName(name: string) {
  return /^[\p{L}\p{N}][\p{L}\p{N}\p{M} &'.()+-]{0,62}$/u.test(name);
}

export function productProblems(
  config: {
    name: string;
    tagline: string;
    description: string;
    links: Record<string, string>;
  },
  siteUrl?: string
): string[] {
  const issues: string[] = [];
  if (
    !validProjectName(config.name) ||
    /^(Cloudflare Starter|Starter|My app)$/i.test(config.name)
  )
    issues.push("Set a product name in packages/ui/src/brand/product.json");
  if (!config.description.trim() || !config.tagline.trim())
    issues.push("Provide the product tagline and description.");
  for (const [label, url] of Object.entries(config.links)) {
    if (!url) continue;
    if (
      label === "support" &&
      /^mailto:[^@\s]+@[^@\s]+$/.test(url) &&
      !placeholder(url.split("@")[1].toLowerCase())
    )
      continue;
    if (/^\/(?![/\\])[^\s\\]*$/.test(url)) continue;
    if (
      !/^https:\/\//.test(url) ||
      !URL.canParse(url) ||
      placeholder(new URL(url).hostname)
    )
      issues.push(`Replace the ${label} link with a product URL.`);
  }
  if (
    siteUrl !== undefined &&
    (!siteUrl.startsWith("https://") ||
      !URL.canParse(siteUrl) ||
      placeholder(new URL(siteUrl).hostname))
  )
    issues.push(
      "Set your deployed hostname, including SITE_URL in apps/web/package.json."
    );
  return issues;
}

function placeholder(host: string) {
  return /(^|\.)(example\.(com|org|net)|example|starter\.flooper\.me|localhost)$/.test(
    host
  );
}

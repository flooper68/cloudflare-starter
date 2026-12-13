import identity from "./product.json" with { type: "json" };

export type ProductPreset = "minimal" | "saas" | "showcase";

export function parsePreset(value: string): ProductPreset {
  if (value === "minimal" || value === "saas" || value === "showcase")
    return value;
  throw new Error("Choose a preset: minimal, saas or showcase");
}

/** Public product configuration. Never include secrets here. */
export function defineProduct(config: typeof identity) {
  const preset = parsePreset(config.preset);
  return {
    ...config,
    tagline: config.tagline.replaceAll("{name}", config.name),
    preset,
    showcase: preset === "showcase",
    defaults:
      preset === "minimal"
        ? ({ workspace: "personal", billing: "off" } as const)
        : ({ workspace: "multi", billing: "manual" } as const),
  };
}
export const product = defineProduct(identity);

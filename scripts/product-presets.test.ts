import { describe, expect, it } from "vitest";
import { defineProduct, product } from "../packages/ui/src/brand/product";
import { ROOT } from "./lib";
import {
  presetManifest,
  productProblems,
  projectPreset,
  validProjectName,
} from "./product-presets";
import { readManifest, selectComponents } from "./starter-strip-lib";

describe("generated product identity", () => {
  it("uses explicit local defaults without treating a new project as a showcase", () => {
    expect(projectPreset(undefined, "showcase")).toBe("saas");
    expect(projectPreset(undefined, "minimal")).toBe("minimal");
    expect(defineProduct({ ...product, preset: "minimal" }).defaults).toEqual({
      workspace: "personal",
      billing: "off",
    });
    expect(defineProduct({ ...product, preset: "saas" }).defaults).toEqual({
      workspace: "multi",
      billing: "manual",
    });
    expect(() => projectPreset("foo", "showcase")).toThrow("preset");
  });
  it("can retain the showcase independently of production account values", () => {
    const chosen = (preset: "saas" | "showcase") =>
      selectComponents(presetManifest(readManifest(ROOT), preset), {}).map(
        (c) => c.id
      );
    expect(chosen("saas")).toContain("tasks");
    expect(chosen("showcase")).not.toContain("tasks");
    expect(chosen("showcase")).not.toContain("developer-demos");
    expect(chosen("showcase")).toContain("production-instance");
  });
  it("accepts international names and rejects unfinished customer links and placeholder domains", () => {
    const app = {
      ...product,
      name: "Café & Co",
      links: { support: "mailto:help@cafe.test", terms: "/terms" },
    };
    expect(validProjectName(app.name)).toBe(true);
    expect(validProjectName('Foo"\nBAR=1')).toBe(false);
    expect(productProblems(app, "https://cafe.test")).toEqual([]);
    expect(
      productProblems(
        {
          ...app,
          links: {
            support: "//invalid",
            privacy: "https://example.com/privacy",
          },
        },
        "https://app.example.com"
      )
    ).toHaveLength(3);
  });
});

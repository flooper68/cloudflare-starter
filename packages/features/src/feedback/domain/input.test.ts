import { describe, expect, it } from "vitest";
import { decodeScreenshot, feedbackInputSchema } from "./input";

describe("private feedback input", () => {
  it("requires a bounded message and accepts only an explicit image", () => {
    expect(feedbackInputSchema.parse({ message: "  Better search  " })).toEqual(
      { message: "Better search" }
    );
    for (const input of [
      { message: "   " },
      { message: "x".repeat(2001) },
      { message: "hi", userId: "other" },
      {
        message: "hi",
        screenshot: { contentType: "image/svg+xml", base64: "aaaa" },
      },
      {
        message: "hi",
        screenshot: { contentType: "image/png", base64: "<bad>" },
      },
    ])
      expect(feedbackInputSchema.safeParse(input).success).toBe(false);
  });
  it("checks the type against the image bytes and caps decoded size", () => {
    const base64 =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    expect(
      decodeScreenshot({ base64, contentType: "image/png" }).bytes.length
    ).toBe(68);
    expect(() =>
      decodeScreenshot({ base64, contentType: "image/jpeg" })
    ).toThrow();
    expect(() =>
      decodeScreenshot({
        base64: "A".repeat(1398104),
        contentType: "image/png",
      })
    ).toThrow(/1 MB/);
  });
});

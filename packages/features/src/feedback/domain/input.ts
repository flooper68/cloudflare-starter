import { z } from "zod";
import { profileImageType } from "../../kernel";
export const feedbackInputSchema = z
  .object({
    message: z.string().trim().min(1).max(2000),
    screenshot: z
      .object({
        contentType: z.enum(["image/png", "image/jpeg", "image/webp"]),
        base64: z
          .string()
          .max(Math.ceil((1024 * 1024) / 3) * 4)
          .base64(),
      })
      .strict()
      .optional(),
  })
  .strict();

export function decodeScreenshot(
  input: NonNullable<z.infer<typeof feedbackInputSchema>["screenshot"]>
) {
  const bytes = Uint8Array.from(atob(input.base64), (c) => c.charCodeAt(0));
  return { bytes, contentType: profileImageType(bytes, input.contentType) };
}

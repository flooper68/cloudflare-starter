import { expect, it } from "vitest";
import {
  agentEndpointCopiedEvent,
  agentGuideOpenedEvent,
  onboardingStepCompletedEvent,
  onboardingStepSkippedEvent,
} from "./analytics-events";

it("accepts a known step without user content", () => {
  for (const def of [
    onboardingStepSkippedEvent,
    onboardingStepCompletedEvent,
  ]) {
    expect(def.properties.safeParse({ step: "agent" }).success).toBe(true);
    expect(def.properties.safeParse({ step: "other" }).success).toBe(false);
  }
  for (const def of [agentGuideOpenedEvent, agentEndpointCopiedEvent]) {
    expect(def.properties.safeParse({}).success).toBe(true);
    expect(def.properties.safeParse({ url: "example" }).success).toBe(false);
  }
});

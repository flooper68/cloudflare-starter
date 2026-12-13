// Composition root for product analytics: every event the app may send. Features declare
// their events in their domain (domain/analytics-events.ts, defineEvent) and track them
// with trackEvent; registering one here is what lets it in. test/architecture/product-analytics.test.ts
// checks that every declared event is registered and tracked, and that every tracked or
// client-sent name is here. Guide: docs/guides/how-to-setup-product-analytics.md
import {
  signedUpEvent,
  signUpFailedEvent,
  signUpStartedEvent,
} from "./accounts";
import { containerRunStartedEvent } from "./container-runs";
import { fileUploadedEvent } from "./files";
import { noteCreatedEvent } from "./notes";
import {
  agentActionSucceededEvent,
  agentEndpointCopiedEvent,
  agentGuideOpenedEvent,
  agentToolSucceededEvent,
  commandPaletteItemSelectedEvent,
  commandPaletteOpenedEvent,
  createEventCatalog,
  docsPageViewedEvent,
  featureTriedEvent,
  onboardingCompletedEvent,
  onboardingDismissedEvent,
  onboardingStartedEvent,
  onboardingStepCompletedEvent,
  onboardingStepSkippedEvent,
  pageViewedEvent,
  sessionReturnedEvent,
  siteCtaClickedEvent,
  siteFeatureMapUsedEvent,
  sitePageEngagedEvent,
  sitePageScrolledEvent,
  sitePageViewedEvent,
  siteVideoCompletedEvent,
  siteVideoPlayedEvent,
} from "./product-analytics";
import { memberJoinedEvent, workspaceCreatedEvent } from "./workspaces";

export const analyticsEvents = createEventCatalog([
  signedUpEvent,
  fileUploadedEvent,
  noteCreatedEvent,
  containerRunStartedEvent,
  workspaceCreatedEvent,
  memberJoinedEvent,
  pageViewedEvent,
  commandPaletteOpenedEvent,
  agentGuideOpenedEvent,
  agentEndpointCopiedEvent,
  agentToolSucceededEvent,
  agentActionSucceededEvent,
  onboardingStartedEvent,
  onboardingStepCompletedEvent,
  onboardingStepSkippedEvent,
  onboardingCompletedEvent,
  onboardingDismissedEvent,
  commandPaletteItemSelectedEvent,
  signUpStartedEvent,
  signUpFailedEvent,
  featureTriedEvent,
  sessionReturnedEvent,
  sitePageViewedEvent,
  sitePageScrolledEvent,
  sitePageEngagedEvent,
  siteCtaClickedEvent,
  siteVideoPlayedEvent,
  siteVideoCompletedEvent,
  siteFeatureMapUsedEvent,
  docsPageViewedEvent,
]);

/**
 * Every recorder script, by id. The ids are the `scripted` videos of
 * src/content/videos.ts; media/media.test.ts checks that the two agree.
 */

import { agents } from "./agents";
import { apiKeys } from "./api-keys";
import { feedback } from "./feedback";
import {
  loopAgentNote,
  loopConsent,
  loopHealth,
  loopInvite,
  loopJobMail,
} from "./loops";
import { tour } from "./tour";
import type { VideoScript } from "./types";
import { webhooks } from "./webhooks";

export const SCRIPTS: readonly VideoScript[] = [
  tour,
  agents,
  apiKeys,
  webhooks,
  feedback,
  loopAgentNote,
  loopInvite,
  loopJobMail,
  loopHealth,
  loopConsent,
];

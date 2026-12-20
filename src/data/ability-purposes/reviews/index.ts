import type { PurposeReview } from "./types";

// Only reviewed drafts belong here. Append after the matching delta in PURPOSE_RELEASES.
// This module is worker-only. Review notes and source locators never enter catalog replicas.
export const REVIEWED_UPDATES: readonly PurposeReview[] = [];

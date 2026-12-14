import { describe, expect, it } from "vitest";
import type { ContactsSettings } from "../../types";
import { buildBackupPayload } from "./backupPayload";

describe("buildBackupPayload", () => {
    it("wraps organizations and memberships with versioned stores", () => {
        const settings = { version: 1, notebookId: "n" } as ContactsSettings;
        const payload = buildBackupPayload({
            settings,
            interactions: { version: 1, events: [] },
            organizations: [],
            memberships: [],
            anniversaries: { version: 1, anniversaries: [] },
            ledger: { version: 1, entries: [] },
            homeGeo: { version: 1, entries: {} },
        }, "2026-01-01T00:00:00.000Z");
        expect(payload).toMatchObject({
            version: 1,
            savedAt: "2026-01-01T00:00:00.000Z",
            settings,
            organizations: { version: 1, organizations: [] },
            memberships: { version: 1, memberships: [] },
            homeGeo: { version: 1, entries: {} },
        });
    });
});

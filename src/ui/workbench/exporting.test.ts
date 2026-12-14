import { describe, expect, it } from "vitest";
import type { ContactsSettings } from "../../types";
import { buildJsonExport } from "./exporting";

describe("buildJsonExport", () => {
    it("builds a versioned export payload", () => {
        const payload = buildJsonExport({
            settings: { version: 1 } as ContactsSettings,
            contacts: [],
            organizations: [],
            memberships: [],
            interactions: [],
            anniversaries: [],
            ledger: [],
        }, "2026-01-01T00:00:00.000Z");
        expect(payload).toMatchObject({ version: 1, exportedAt: "2026-01-01T00:00:00.000Z", contacts: [], ledger: [] });
    });
});

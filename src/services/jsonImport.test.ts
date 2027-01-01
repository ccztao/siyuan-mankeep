import { describe, expect, it } from "vitest";
import { previewJsonExport } from "./jsonImport";

describe("previewJsonExport", () => {
    it("rejects malformed JSON", () => {
        expect(previewJsonExport("not json").valid).toBe(false);
    });
    it("checks required arrays and counts entries", () => {
        const payload = { version: 1, settings: {}, contacts: [{ docId: "d", name: "A" }], organizations: [], memberships: [], interactions: [], anniversaries: [], ledger: [] };
        const p = previewJsonExport(JSON.stringify(payload));
        expect(p.valid).toBe(true);
        expect(p.counts.contacts).toBe(1);
    });
    it("rejects unknown versions and missing arrays", () => {
        expect(previewJsonExport(JSON.stringify({ version: 2, settings: {} })).valid).toBe(false);
    });
});

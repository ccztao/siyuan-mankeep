import { describe, expect, it } from "vitest";
import type { ContactsSettings } from "../../types";
import { mergeRestoredSettings } from "./restoreSettings";

describe("mergeRestoredSettings", () => {
    it("restores preferences without replacing current workspace anchors", () => {
        const current = { version: 1 as const, notebookId: "n", selfDocId: "me", staleDays: 60, birthdayWindowDays: 30, amapKey: "k" } as ContactsSettings;
        const merged = mergeRestoredSettings(current, { staleDays: 10, birthdayWindowDays: 7, selfDocId: "other", amapKey: "k2", notebookId: "bad" });
        expect(merged).toMatchObject({ notebookId: "n", selfDocId: "other", staleDays: 10, birthdayWindowDays: 7, amapKey: "k2" });
    });
});

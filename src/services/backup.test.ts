import { describe, expect, it } from "vitest";
import { backupSummary, parseBackup } from "./backup";

describe("parseBackup", () => {
    it("rejects payloads without settings", () => {
        expect(parseBackup("```json\n{\"interactions\":{\"version\":1,\"events\":[]}}\n```")).toBeNull();
    });
    it("parses and summarizes a payload", () => {
        const body = "```json\n" + JSON.stringify({ savedAt: "2026-01-01", settings: { version: 1 } }) + "\n```";
        const payload = parseBackup(body);
        expect(payload?.savedAt).toBe("2026-01-01");
        expect(backupSummary(payload!)).toContain("0 条互动");
    });
});

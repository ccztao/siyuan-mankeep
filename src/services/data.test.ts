import { describe, expect, it } from "vitest";
import { normalizeUiPreferences } from "./data";

describe("normalizeUiPreferences", () => {
    it("accepts the purple theme and defaults unknown themes to blue", () => {
        expect(normalizeUiPreferences({ theme: "purple" }).theme).toBe("purple");
        expect(normalizeUiPreferences({ theme: "unknown" }).theme).toBe("blue");
    });
    it("falls back safely when raw data is invalid", () => {
        const prefs = normalizeUiPreferences("{bad json");
        expect(prefs).toMatchObject({ view: "cards", theme: "blue", language: "zh", mapProvider: "amap" });
    });
});

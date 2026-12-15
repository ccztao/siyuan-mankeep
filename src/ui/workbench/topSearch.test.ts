import { describe, expect, it } from "vitest";
import { isSearchableView, topSearchPlaceholder, topSearchValue } from "./topSearch";

describe("topSearch", () => {
    it("identifies searchable views", () => {
        expect(isSearchableView("home")).toBe(true);
        expect(isSearchableView("calendar")).toBe(false);
    });
    it("keeps placeholders per view", () => {
        expect(topSearchPlaceholder("people")).toContain("标签");
        expect(topSearchPlaceholder("calendar")).toContain("联系人、组织");
    });
});

describe("topSearchValue", () => {
    it("selects the current view query", () => {
        const state = { home: "h", people: "p", orgs: "o", graph: "g", map: "m" };
        expect(topSearchValue("people", state)).toBe("p");
        expect(topSearchValue("calendar", state)).toBe("");
    });
});

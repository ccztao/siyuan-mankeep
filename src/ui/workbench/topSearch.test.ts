import { describe, expect, it } from "vitest";
import { isSearchableView, topSearchPlaceholder } from "./topSearch";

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

import { describe, expect, it } from "vitest";
import { firstEnabledIndex, lastEnabledIndex, nextEnabledIndex } from "./selectNavigation";

const options = [{ value: "a" }, { value: "b", disabled: true }, { value: "c" }, { value: "d" }];

describe("selectNavigation", () => {
    it("finds enabled boundaries", () => {
        expect(firstEnabledIndex(options)).toBe(0);
        expect(lastEnabledIndex(options)).toBe(3);
        expect(firstEnabledIndex([{ value: "x", disabled: true }])).toBe(-1);
    });
    it("wraps and skips disabled options in both directions", () => {
        expect(nextEnabledIndex(options, 0, 1)).toBe(2);
        expect(nextEnabledIndex(options, 2, 1)).toBe(3);
        expect(nextEnabledIndex(options, 3, 1)).toBe(0);
        expect(nextEnabledIndex(options, 0, -1)).toBe(3);
        expect(nextEnabledIndex(options, 3, -1)).toBe(2);
    });
    it("returns -1 for empty or all-disabled lists", () => {
        expect(nextEnabledIndex([], -1, 1)).toBe(-1);
        expect(nextEnabledIndex([{ value: "x", disabled: true }], -1, 1)).toBe(-1);
    });
});

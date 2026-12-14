import { describe, expect, it } from "vitest";
import { VIEW_TITLES } from "./viewTitles";

describe("VIEW_TITLES", () => {
    it("covers all seven workbench views", () => {
        expect(Object.keys(VIEW_TITLES)).toHaveLength(7);
        expect(VIEW_TITLES.graph).toBe("关系图谱");
        expect(VIEW_TITLES.map).toBe("地图");
    });
});

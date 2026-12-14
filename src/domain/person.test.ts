import { describe, expect, it } from "vitest";
import type { Contact } from "../types";
import { contactMatches, sortContacts, validateDraft } from "./person";

function contact(overrides: Partial<Contact>): Contact {
    return {
        docId: "doc", itemId: "item", name: "", englishName: "", phone: "", email: "", wechat: "",
        birthday: "", isLunar: false, group: "", tags: [], org: "", title: "", relationship: "",
        address: "", city: "", nativePlace: "", hobbies: "", financial: "", carPlate: "", carBrand: "",
        taboos: "", note: "", relatedItemIds: [], ...overrides,
    };
}

describe("contactMatches", () => {
    const c = contact({ name: "张三", phone: "13800000000", wechat: "zhangsan", org: "示例公司", tags: ["朋友"] });
    it("returns true for empty query", () => expect(contactMatches(c, "  ")).toBe(true));
    it("searches name, phone, wechat, org and tags", () => {
        expect(contactMatches(c, "张")).toBe(true);
        expect(contactMatches(c, "1380")).toBe(true);
        expect(contactMatches(c, "zhang")).toBe(true);
        expect(contactMatches(c, "示例")).toBe(true);
        expect(contactMatches(c, "朋友")).toBe(true);
        expect(contactMatches(c, "不存在")).toBe(false);
    });
});

describe("sortContacts", () => {
    it("sorts by pinyin name and reverses direction", () => {
        const a = contact({ itemId: "a", name: "张三" });
        const b = contact({ itemId: "b", name: "李四" });
        const c = contact({ itemId: "c", name: "王五" });
        const asc = sortContacts([b, c, a], "name", "asc").map((x) => x.name);
        const desc = sortContacts([b, c, a], "name", "desc").map((x) => x.name);
        expect(asc).toEqual(["李四", "王五", "张三"]);
        expect(desc).toEqual([...asc].reverse());
    });
    it("sorts common polyphonic surnames by surname reading", () => {
        const zeng = contact({ itemId: "zeng", name: "曾小明" });
        const zhang = contact({ itemId: "zhang", name: "张小明" });
        expect(sortContacts([zhang, zeng], "name", "asc").map((x) => x.itemId)).toEqual(["zeng", "zhang"]);
    });
    it("sorts recent by updatedAt", () => {
        const old = contact({ itemId: "old", name: "旧", updatedAt: 10 });
        const fresh = contact({ itemId: "fresh", name: "新", updatedAt: 100 });
        expect(sortContacts([old, fresh], "recent", "desc").map((x) => x.itemId)).toEqual(["fresh", "old"]);
    });
});

describe("validateDraft", () => {
    it("rejects invalid email and date", () => {
        const errors = validateDraft({ ...contact({}), name: "张三", email: "bad", birthday: "2024-02-30" });
        expect(errors.join(" ")).toContain("邮箱");
        expect(errors.join(" ")).toContain("生日");
    });
    it("accepts a valid draft", () => {
        expect(validateDraft({ ...contact({}), name: "张三", email: "a@b.com", birthday: "2024-02-29" })).toEqual([]);
    });
});

import { describe, expect, it } from "vitest";
import { interactionNoteWithoutMentions } from "./interactionNote";

describe("interactionNoteWithoutMentions", () => {
    it("strips @ mentions and block refs", () => {
        expect(interactionNoteWithoutMentions("聊了合作 @张三 ((2026-abc))  @李四", "张三")).toBe("聊了合作");
    });
    it("collapses whitespace and handles empty input", () => {
        expect(interactionNoteWithoutMentions("  hello   world  ", "")).toBe("hello world");
        expect(interactionNoteWithoutMentions("", "张三")).toBe("");
    });
});

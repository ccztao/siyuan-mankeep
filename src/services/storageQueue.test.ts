import { describe, expect, it } from "vitest";
import { enqueueStorageTask, isStorageConflict, recordStoreRevision, withStoreSave } from "./storageQueue";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("enqueueStorageTask", () => {
    it("runs tasks for the same key in order", async () => {
        const events: number[] = [];
        await Promise.all([
            enqueueStorageTask("store", async () => { events.push(1); await delay(20); events.push(2); }),
            enqueueStorageTask("store", async () => { events.push(3); await delay(1); events.push(4); }),
        ]);
        expect(events).toEqual([1, 2, 3, 4]);
    });
    it("does not let a failed task block later writes", async () => {
        await expect(enqueueStorageTask("fail", async () => { throw new Error("boom"); })).rejects.toThrow("boom");
        await expect(enqueueStorageTask("fail", async () => "ok")).resolves.toBe("ok");
    });
    it("allows different stores to proceed independently", async () => {
        const events: string[] = [];
        await Promise.all([
            enqueueStorageTask("a", async () => { events.push("a"); }),
            enqueueStorageTask("b", async () => { events.push("b"); }),
        ]);
        expect(events.sort()).toEqual(["a", "b"]);
    });
});

describe("withStoreSave revision checks", () => {
    it("rejects stale writes when another window changed the store", async () => {
        let persisted: unknown = { version: 1, items: ["a"] };
        const plugin = { loadData: async () => persisted, saveData: async (_file: string, value: unknown) => { persisted = value; } } as any;
        const first = recordStoreRevision({ version: 1, items: ["a"] }, persisted);
        const second = recordStoreRevision({ version: 1, items: ["a"] }, persisted);
        first.items.push("b");
        await withStoreSave(plugin, "store.json", first, () => plugin.saveData("store.json", first));
        second.items.push("c");
        await expect(withStoreSave(plugin, "store.json", second, () => plugin.saveData("store.json", second))).rejects.toThrow("其他窗口");
        expect(JSON.parse(JSON.stringify(persisted))).toEqual({ version: 1, items: ["a", "b"] });
    });
});

describe("isStorageConflict", () => {
    it("recognizes stale-write errors only", () => {
        expect(isStorageConflict(new Error("数据已在其他窗口更新，请刷新后重试"))).toBe(true);
        expect(isStorageConflict(new Error("其他错误"))).toBe(false);
    });
});

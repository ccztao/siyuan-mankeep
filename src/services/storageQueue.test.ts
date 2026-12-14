import { describe, expect, it } from "vitest";
import { enqueueStorageTask } from "./storageQueue";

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

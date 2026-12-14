import { describe, expect, it } from "vitest";
import { migrateStoreValue, StoreSchemaError } from "./storeSchema";

describe("migrateStoreValue", () => {
    it("passes current version through", () => {
        const input = { version: 1, items: [] };
        expect(migrateStoreValue("test", input, 1)).toEqual(input);
    });
    it("applies registered migrations in order", () => {
        const result = migrateStoreValue("test", { version: 1, a: 1 }, 2, {
            1: (value) => ({ ...value, version: 2, migrated: true }),
        });
        expect(result).toEqual({ version: 2, a: 1, migrated: true });
    });
    it("rejects data from a newer plugin version instead of silently overwriting it", () => {
        expect(() => migrateStoreValue("test", { version: 2 }, 1)).toThrow(StoreSchemaError);
    });
});

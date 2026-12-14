import { describe, expect, it } from "vitest";
import type { Contact } from "../types";
import { normalizeHomeAddress, normalizeHomeGeo, withHomeGeo } from "./homeGeo";

describe("homeGeo normalization", () => {
    it("keeps valid entries and drops invalid values", () => {
        const store = normalizeHomeGeo({ entries: {
            a: { lng: 120.1, lat: 30.2, address: " 某地址 " },
            b: { lng: "120", lat: 30, address: "bad" },
            c: { lng: 120, lat: 30 },
        } });
        expect(Object.keys(store.entries)).toEqual(["a", "c"]);
        expect(store.entries.a.address).toBe("某地址");
    });
    it("normalizes address whitespace and case", () => {
        expect(normalizeHomeAddress("  A   B  ")).toBe("a b");
    });
    it("applies stored coordinates to matching contacts without mutating inputs", () => {
        const contacts = [{ docId: "a", address: "x" } as Contact, { docId: "b", address: "y" } as Contact];
        const result = withHomeGeo(contacts, { version: 1, entries: { a: { lng: 1, lat: 2, address: "x" } } });
        expect(result[0].homeLng).toBe(1);
        expect(result[1].homeLng).toBeUndefined();
        expect(contacts[0].homeLng).toBeUndefined();
    });
});

import type { Plugin } from "siyuan";
import type { Contact } from "../types";
import { recordStoreRevision, withStoreSave } from "./storageQueue";
import { migrateStoreValue, StoreSchemaError } from "./storeSchema";

const FILE = "home-geo.json";

export interface HomeGeo {
    lng: number;
    lat: number;
    address: string;
}

export interface HomeGeoStore {
    version: 1;
    entries: Record<string, HomeGeo>;
}

export const EMPTY_HOME_GEO: HomeGeoStore = { version: 1, entries: {} };

function valid(value: unknown): HomeGeo | null {
    if (!value || typeof value !== "object") return null;
    const record = value as Record<string, unknown>;
    if (typeof record.lng !== "number" || !Number.isFinite(record.lng)) return null;
    if (typeof record.lat !== "number" || !Number.isFinite(record.lat)) return null;
    return {
        lng: record.lng,
        lat: record.lat,
        address: typeof record.address === "string" ? record.address.trim() : "",
    };
}

export function normalizeHomeGeo(raw: unknown): HomeGeoStore {
    let value = raw;
    if (typeof value === "string") {
        try { value = JSON.parse(value); } catch { value = null; }
    }
    const source = value && typeof value === "object" ? (value as { entries?: unknown }).entries : null;
    const entries: Record<string, HomeGeo> = {};
    if (source && typeof source === "object") {
        for (const [docId, item] of Object.entries(source as Record<string, unknown>)) {
            const geo = valid(item);
            if (docId && geo) entries[docId] = geo;
        }
    }
    return { version: 1, entries };
}

export async function loadHomeGeo(plugin: Plugin): Promise<HomeGeoStore> {
    try {
        const raw = await plugin.loadData(FILE);
        const migrated = migrateStoreValue("homeGeo", raw, 1);
        return recordStoreRevision(normalizeHomeGeo(migrated), raw);
    } catch (error) {
        if (error instanceof StoreSchemaError) throw error;
        return { version: 1, entries: {} };
    }
}

export async function saveHomeGeo(plugin: Plugin, store: HomeGeoStore): Promise<void> {
    await withStoreSave(plugin, FILE, store, async () => {
        const result = await plugin.saveData(FILE, store);
        if (result && typeof result === "object" && "code" in result && (result as { code: number }).code !== 0) {
            throw new Error("家庭地址坐标保存失败");
        }
    });
}

export function normalizeHomeAddress(address: string): string {
    return address.trim().replace(/\s+/g, " ").toLowerCase();
}

export function withHomeGeo(contacts: Contact[], store: HomeGeoStore): Contact[] {
    return contacts.map((contact) => {
        const geo = store.entries[contact.docId];
        if (!geo) return contact;
        return { ...contact, homeLng: geo.lng, homeLat: geo.lat, homeMapAddress: geo.address };
    });
}

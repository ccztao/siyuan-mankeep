import type { Plugin } from "siyuan";
import { recordStoreRevision, withStoreSave } from "./storageQueue";

const FILE = "contact-photos.json";

export type ContactPhotoStore = Record<string, string>;

export async function loadContactPhotos(plugin: Plugin): Promise<ContactPhotoStore> {
    try {
        const raw = await plugin.loadData(FILE);
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
        const result: ContactPhotoStore = {};
        for (const [docId, value] of Object.entries(raw as Record<string, unknown>)) {
            if (typeof docId === "string" && typeof value === "string" && value.startsWith("data:image/")) result[docId] = value;
        }
        return recordStoreRevision(result, raw);
    } catch {
        return {};
    }
}

export async function saveContactPhotos(plugin: Plugin, store: ContactPhotoStore): Promise<void> {
    await withStoreSave(plugin, FILE, store, () => plugin.saveData(FILE, store));
}

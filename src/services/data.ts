/** 插件自管数据：设置、互动记录、界面偏好。全部落在 petal 私有目录。 */
import type { Plugin } from "siyuan";
import type { ContactsSettings, Interaction, InteractionStore } from "../types";
import { ID_PATTERN } from "../api/kernel";
import { parseDateString, todayString } from "../domain/format";
import { recordStoreRevision, withStoreSave } from "./storageQueue";
import { migrateStoreValue, StoreSchemaError } from "./storeSchema";

export const SETTINGS_FILE = "settings.json";
export const INTERACTIONS_FILE = "interactions.json";
export const UI_FILE = "ui.json";

const FIELD_KEYS = ["phone", "email", "wechat", "birthday", "lunarBirthday", "group", "tags", "org", "title", "englishName", "relationship", "address", "city", "nativePlace", "hobbies", "financial", "carPlate", "carBrand", "taboos", "note", "related"] as const;

export function normalizeSettings(raw: unknown): ContactsSettings | null {
    let value = raw;
    if (typeof value === "string") {
        try {
            value = JSON.parse(value);
        } catch {
            return null;
        }
    }
    if (!value || typeof value !== "object") return null;
    const record = value as Record<string, unknown>;
    const required = ["notebookId", "notebookName", "hostDocId", "dbBlockId", "avId"] as const;
    for (const key of required) {
        if (typeof record[key] !== "string" || !record[key]) return null;
    }
    for (const key of ["notebookId", "hostDocId", "dbBlockId", "avId"] as const) {
        if (!ID_PATTERN.test(record[key] as string)) return null;
    }
    const fieldMapRaw = record.fieldMap && typeof record.fieldMap === "object" ? record.fieldMap as Record<string, unknown> : {};
    // 允许部分字段缺失：设置页可以体检后补建，不要因为一列缺失就丢掉整个工作区设置。
    const fieldMap = {} as Record<(typeof FIELD_KEYS)[number], string>;
    for (const key of FIELD_KEYS) {
        const id = fieldMapRaw[key];
        // 字段 ID 只用于 AV 端点；不在这里用文档 ID 的严格形状拒绝，交给体检判断列是否存在。
        fieldMap[key] = typeof id === "string" && id.length > 0 ? id : "";
    }
    return {
        version: 1,
        notebookId: record.notebookId as string,
        notebookName: record.notebookName as string,
        hostDocId: record.hostDocId as string,
        dbBlockId: record.dbBlockId as string,
        avId: record.avId as string,
        fieldMap,
        createdAt: typeof record.createdAt === "string" ? record.createdAt : new Date().toISOString(),
        staleDays: typeof record.staleDays === "number" && record.staleDays > 0 ? record.staleDays : 60,
        birthdayWindowDays: typeof record.birthdayWindowDays === "number" && record.birthdayWindowDays > 0 ? record.birthdayWindowDays : 30,
        selfDocId: typeof record.selfDocId === "string" && ID_PATTERN.test(record.selfDocId) ? record.selfDocId : "",
        amapKey: typeof record.amapKey === "string" ? record.amapKey.trim() : "",
        mapDefaultRegion: typeof record.mapDefaultRegion === "string" ? record.mapDefaultRegion.trim() : "",
        storageMode: record.storageMode === "subfolder" ? "subfolder" : "notebook",
        parentPath: typeof record.parentPath === "string" ? record.parentPath.trim() : "",
        parentDocId: typeof record.parentDocId === "string" && ID_PATTERN.test(record.parentDocId) ? record.parentDocId : "",
    };
}

export async function loadSettings(plugin: Plugin): Promise<ContactsSettings | null> {
    try {
        const raw = await plugin.loadData(SETTINGS_FILE);
        const migrated = migrateStoreValue("settings", raw, 1);
        const normalized = normalizeSettings(migrated);
        return normalized ? recordStoreRevision(normalized, raw) : null;
    } catch (error) {
        if (error instanceof StoreSchemaError) throw error;
        return null;
    }
}

export async function saveSettings(plugin: Plugin, settings: ContactsSettings): Promise<void> {
    await withStoreSave(plugin, SETTINGS_FILE, settings, async () => {
        const result = await plugin.saveData(SETTINGS_FILE, settings);
        if (result && typeof result === "object" && "code" in result && (result as { code: number }).code !== 0) {
            throw new Error("设置保存失败");
        }
    });
}

export function emptyInteractionStore(): InteractionStore {
    return { version: 1, events: [] };
}

export function normalizeInteractionStore(raw: unknown): InteractionStore {
    let value = raw;
    if (typeof value === "string") {
        try {
            value = JSON.parse(value);
        } catch {
            return emptyInteractionStore();
        }
    }
    if (!value || typeof value !== "object") return emptyInteractionStore();
    const eventsRaw = (value as { events?: unknown }).events;
    if (!Array.isArray(eventsRaw)) return emptyInteractionStore();
    const events: Interaction[] = [];
    for (const entry of eventsRaw) {
        if (!entry || typeof entry !== "object") continue;
        const record = entry as Record<string, unknown>;
        if (typeof record.id !== "string" || typeof record.docId !== "string") continue;
        if (!ID_PATTERN.test(record.docId)) continue;
        const date = typeof record.date === "string" && parseDateString(record.date) ? record.date : todayString();
        const kind = ["meeting", "call", "voice", "video", "message", "gift", "other"].includes(String(record.kind)) ? String(record.kind) as Interaction["kind"] : "other";
        events.push({
            id: record.id,
            docId: record.docId,
            date,
            kind,
            note: typeof record.note === "string" ? record.note : "",
            location: typeof record.location === "string" ? record.location : undefined,
            groupId: typeof record.groupId === "string" && record.groupId ? record.groupId : undefined,
            createdAt: typeof record.createdAt === "number" ? record.createdAt : Date.now(),
        });
    }
    events.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
    return { version: 1, events };
}

export async function loadInteractions(plugin: Plugin): Promise<InteractionStore> {
    try {
        const raw = await plugin.loadData(INTERACTIONS_FILE);
        const migrated = migrateStoreValue("interactions", raw, 1);
        return recordStoreRevision(normalizeInteractionStore(migrated), raw);
    } catch (error) {
        if (error instanceof StoreSchemaError) throw error;
        return emptyInteractionStore();
    }
}

export async function saveInteractions(plugin: Plugin, store: InteractionStore): Promise<void> {
    await withStoreSave(plugin, INTERACTIONS_FILE, store, async () => {
        const result = await plugin.saveData(INTERACTIONS_FILE, store);
        if (result && typeof result === "object" && "code" in result && (result as { code: number }).code !== 0) {
            throw new Error("互动记录保存失败");
        }
    });
}

export type ThemeColor = "blue" | "orange" | "green" | "purple";
export type MapProvider = "amap" | "baidu" | "google";
export type UiLanguage = "zh" | "en";

export interface ContactCardFields {
    org: boolean;
    phone: boolean;
    wechat: boolean;
    email: boolean;
    birthday: boolean;
    tags: boolean;
    group: boolean;
}

export const DEFAULT_CARD_FIELDS: ContactCardFields = {
    org: true, phone: true, wechat: true, email: true, birthday: true, tags: true, group: true,
};

export interface UiPreferences {
    view: "cards" | "table";
    sort: "name" | "recent" | "birthday";
    direction: "asc" | "desc";
    theme: ThemeColor;
    mapProvider: MapProvider;
    language: UiLanguage;
    cardFields: ContactCardFields;
}

export function normalizeUiPreferences(raw: unknown): UiPreferences {
    let value = raw;
    if (typeof value === "string") {
        try {
            value = JSON.parse(value);
        } catch {
            value = null;
        }
    }
    const record = value && typeof value === "object" ? value as Record<string, unknown> : {};
    const view = record.view === "table" ? "table" : "cards";
    const sort = record.sort === "recent" || record.sort === "birthday" ? record.sort : "name";
    const direction = record.direction === "desc"
        ? "desc"
        : record.direction === "asc"
            ? "asc"
            : sort === "recent" ? "desc" : "asc";
    const theme: ThemeColor = record.theme === "orange" || record.theme === "green" || record.theme === "purple" ? record.theme : "blue";
    const mapProvider: MapProvider = record.mapProvider === "baidu"
        ? "baidu"
        : record.mapProvider === "google" ? "google" : "amap";
    const language: UiLanguage = record.language === "en" ? "en" : "zh";
    const rawFields = (record.cardFields && typeof record.cardFields === "object") ? record.cardFields as Record<string, unknown> : {};
    const cardFields: ContactCardFields = {
        org: rawFields.org !== false,
        phone: rawFields.phone !== false,
        wechat: rawFields.wechat !== false,
        email: rawFields.email !== false,
        birthday: rawFields.birthday !== false,
        tags: rawFields.tags !== false,
        group: rawFields.group !== false,
    };
    return { view, sort, direction, theme, mapProvider, language, cardFields };
}

export async function loadUiPreferences(plugin: Plugin): Promise<UiPreferences> {
    try {
        const raw = await plugin.loadData(UI_FILE);
        return recordStoreRevision(normalizeUiPreferences(raw), raw);
    } catch {
        return { view: "cards", sort: "name", direction: "asc", theme: "blue", mapProvider: "amap", language: "zh", cardFields: { ...DEFAULT_CARD_FIELDS } };
    }
}

export async function saveUiPreferences(plugin: Plugin, prefs: UiPreferences): Promise<void> {
    try {
        await withStoreSave(plugin, UI_FILE, prefs, () => plugin.saveData(UI_FILE, prefs));
    } catch {
        /* 偏好保存失败不影响主流程 */
    }
}

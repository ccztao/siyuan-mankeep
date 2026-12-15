/** 联系人纪念日：每年按同月同日重复，保存在插件私有 JSON。 */
import type { Plugin } from "siyuan";
import { recordStoreRevision, withStoreSave } from "./storageQueue";
import { migrateStoreValue, StoreSchemaError } from "./storeSchema";
import type { Anniversary, AnniversaryStore, Contact } from "../types";
import { dateToString, daysBetween, parseDateString, todayString } from "../domain/format";

export const ANNIVERSARIES_FILE = "anniversaries.json";

export interface AnniversaryInfo {
    anniversary: Anniversary;
    contact: Contact;
    nextDate: string;
    days: number;
    years: number;
}

function normalizeDate(value: unknown): string {
    if (typeof value !== "string" || !value.trim()) return "";
    return parseDateString(value.trim()) ? value.trim() : "";
}

export function normalizeAnniversaryStore(raw: unknown): AnniversaryStore {
    let value = raw;
    if (typeof value === "string") {
        try { value = JSON.parse(value); } catch { value = null; }
    }
    const list = value && typeof value === "object" && Array.isArray((value as { anniversaries?: unknown }).anniversaries)
        ? (value as { anniversaries: unknown[] }).anniversaries
        : [];
    const anniversaries: Anniversary[] = [];
    const seen = new Set<string>();
    for (const entry of list) {
        if (!entry || typeof entry !== "object") continue;
        const record = entry as Record<string, unknown>;
        const id = typeof record.id === "string" && record.id ? record.id : `ann-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
        if (seen.has(id)) continue;
        const personDocId = typeof record.personDocId === "string" ? record.personDocId : "";
        const date = normalizeDate(record.date);
        if (!personDocId || !date) continue;
        seen.add(id);
        anniversaries.push({
            id,
            personDocId,
            title: typeof record.title === "string" && record.title.trim() ? record.title.trim() : "纪念日",
            date,
            note: typeof record.note === "string" ? record.note : "",
            createdAt: typeof record.createdAt === "number" ? record.createdAt : Date.now(),
        });
    }
    return { version: 1, anniversaries };
}

export async function loadAnniversaryStore(plugin: Plugin): Promise<AnniversaryStore> {
    try {
        const raw = await plugin.loadData(ANNIVERSARIES_FILE);
        const migrated = migrateStoreValue("anniversaries", raw, 1);
        return recordStoreRevision(normalizeAnniversaryStore(migrated), raw);
    } catch (error) {
        if (error instanceof StoreSchemaError) throw error;
        return { version: 1, anniversaries: [] };
    }
}

export async function saveAnniversaryStore(plugin: Plugin, store: AnniversaryStore): Promise<void> {
    await withStoreSave(plugin, ANNIVERSARIES_FILE, store, async () => {
        const result = await plugin.saveData(ANNIVERSARIES_FILE, store);
        if (result && typeof result === "object" && "code" in result && (result as { code: number }).code !== 0) {
            throw new Error("纪念日保存失败");
        }
    });
}

export async function addAnniversary(plugin: Plugin, input: { personDocId: string; title: string; date: string; note?: string }): Promise<Anniversary> {
    const store = await loadAnniversaryStore(plugin);
    const date = normalizeDate(input.date);
    if (!input.personDocId || !date) throw new Error("纪念日日期不能为空");
    const anniversary: Anniversary = {
        id: `ann-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        personDocId: input.personDocId,
        title: input.title.trim() || "纪念日",
        date,
        note: (input.note ?? "").trim(),
        createdAt: Date.now(),
    };
    store.anniversaries.push(anniversary);
    await saveAnniversaryStore(plugin, store);
    return anniversary;
}

export async function updateAnniversary(plugin: Plugin, id: string, patch: { title: string; date: string; note: string }): Promise<Anniversary> {
    const store = await loadAnniversaryStore(plugin);
    const target = store.anniversaries.find((item) => item.id === id);
    if (!target) throw new Error("纪念日不存在，可能已被删除");
    const date = normalizeDate(patch.date);
    if (!date) throw new Error("纪念日日期不能为空");
    target.title = patch.title.trim() || "纪念日";
    target.date = date;
    target.note = patch.note.trim();
    await saveAnniversaryStore(plugin, store);
    return target;
}

export async function removeAnniversary(plugin: Plugin, id: string): Promise<void> {
    const store = await loadAnniversaryStore(plugin);
    store.anniversaries = store.anniversaries.filter((item) => item.id !== id);
    await saveAnniversaryStore(plugin, store);
}

export function nextAnniversary(anniversary: Anniversary, now = new Date()): { nextDate: string; days: number; years: number } | null {
    const parsed = parseDateString(anniversary.date);
    if (!parsed) return null;
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const month = parsed.getMonth() + 1;
    let day = parsed.getDate();
    const make = (year: number): Date | null => {
        if (month === 2 && day === 29 && !(year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0))) day = 28;
        const candidate = new Date(year, month - 1, day);
        return candidate.getMonth() === month - 1 && candidate.getDate() === day ? candidate : null;
    };
    let candidate = make(today.getFullYear());
    if (!candidate || candidate < today) candidate = make(today.getFullYear() + 1);
    if (!candidate) return null;
    const nextDate = dateToString(candidate);
    const days = daysBetween(todayString(today), nextDate);
    return { nextDate, days: days ?? 0, years: Math.max(0, candidate.getFullYear() - parsed.getFullYear()) };
}

export function upcomingAnniversaries(store: AnniversaryStore, contacts: Contact[], windowDays = 60, now = new Date()): AnniversaryInfo[] {
    const byDoc = new Map(contacts.map((contact) => [contact.docId, contact]));
    const result: AnniversaryInfo[] = [];
    for (const anniversary of store.anniversaries) {
        const contact = byDoc.get(anniversary.personDocId);
        if (!contact) continue;
        const next = nextAnniversary(anniversary, now);
        if (!next || next.days > windowDays) continue;
        result.push({ anniversary, contact, ...next });
    }
    return result.sort((a, b) => a.days - b.days || a.contact.name.localeCompare(b.contact.name, "zh-Hans-CN"));
}

export function anniversariesForPerson(store: AnniversaryStore, personDocId: string): Anniversary[] {
    return store.anniversaries
        .filter((item) => item.personDocId === personDocId)
        .sort((a, b) => a.date.localeCompare(b.date));
}

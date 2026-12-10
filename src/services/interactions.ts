/** 互动记录与“该联系了”投影。记录保存在插件私有 JSON，按 docId 关联。 */
import type { Plugin } from "siyuan";
import type { Contact, Interaction, InteractionKind, InteractionStore } from "../types";
import { dateToString, daysBetween, parseDateString, todayString } from "../domain/format";
import { loadInteractions, saveInteractions } from "./data";

export function newInteractionId(): string {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function addInteraction(plugin: Plugin, docId: string, date: string, kind: InteractionKind, note: string, location = "", groupId = ""): Promise<Interaction> {
    const store = await loadInteractions(plugin);
    const interaction: Interaction = {
        id: newInteractionId(),
        docId,
        date: date || todayString(),
        kind,
        note: note.trim(),
        location: location.trim() || undefined,
        groupId: groupId.trim() || undefined,
        createdAt: Date.now(),
    };
    store.events = [interaction, ...store.events];
    await saveInteractions(plugin, store);
    return interaction;
}

export async function updateInteraction(plugin: Plugin, id: string, date: string, kind: InteractionKind, note: string, location = ""): Promise<void> {
    const store = await loadInteractions(plugin);
    const target = store.events.find((event) => event.id === id);
    if (!target) throw new Error("互动记录不存在，可能已在其他窗口删除");
    target.date = date || todayString();
    target.kind = kind;
    target.note = note.trim();
    target.location = location.trim() || undefined;
    await saveInteractions(plugin, store);
}

export async function removeInteraction(plugin: Plugin, id: string): Promise<void> {
    const store = await loadInteractions(plugin);
    store.events = store.events.filter((event) => event.id !== id);
    await saveInteractions(plugin, store);
}

export function interactionsOf(store: InteractionStore, docId: string): Interaction[] {
    return store.events
        .filter((event) => event.docId === docId)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

export interface RecentContact {
    contact: Contact;
    date: string;
    kind: InteractionKind;
    note: string;
    days: number;
}

export type RecentRange = "week" | "month" | "30d";

function rangeStart(range: RecentRange, today: string): string {
    const parsed = parseDateString(today);
    if (!parsed) return today;
    const start = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
    if (range === "week") {
        const offset = (start.getDay() + 6) % 7;
        start.setDate(start.getDate() - offset);
    } else if (range === "month") {
        start.setDate(1);
    } else {
        start.setDate(start.getDate() - 29);
    }
    return dateToString(start);
}

export function recentContacts(contacts: Contact[], store: InteractionStore, range: RecentRange, today = todayString()): RecentContact[] {
    const from = rangeStart(range, today);
    const latest = new Map<string, Interaction>();
    for (const event of store.events) {
        if (event.date < from || event.date > today) continue;
        if (!contacts.some((contact) => contact.docId === event.docId)) continue;
        const current = latest.get(event.docId);
        if (!current || event.date > current.date || (event.date === current.date && event.createdAt > current.createdAt)) {
            latest.set(event.docId, event);
        }
    }
    return [...latest.values()]
        .map((event) => {
            const contact = contacts.find((item) => item.docId === event.docId)!;
            return { contact, date: event.date, kind: event.kind, note: event.note, days: daysBetween(event.date, today) ?? 0 };
        })
        .sort((a, b) => b.date.localeCompare(a.date) || a.contact.name.localeCompare(b.contact.name, "zh-Hans-CN"));
}

export interface LastContact {
    date: string;
    days: number;
}

export function lastContactByDoc(store: InteractionStore, today = todayString()): Map<string, LastContact> {
    const result = new Map<string, LastContact>();
    for (const event of store.events) {
        const current = result.get(event.docId);
        if (!current || event.date > current.date) {
            const days = daysBetween(event.date, today);
            result.set(event.docId, { date: event.date, days: days === null ? 0 : Math.max(0, days) });
        }
    }
    return result;
}

export interface StaleContact {
    contact: Contact;
    lastDate: string;
    days: number;
    never: boolean;
}

export function staleContacts(contacts: Contact[], store: InteractionStore, thresholdDays: number, today = todayString()): StaleContact[] {
    const last = lastContactByDoc(store, today);
    const result: StaleContact[] = [];
    for (const contact of contacts) {
        const current = last.get(contact.docId);
        if (!current) {
            result.push({ contact, lastDate: "", days: Number.POSITIVE_INFINITY, never: true });
        } else if (current.days >= thresholdDays) {
            result.push({ contact, lastDate: current.date, days: current.days, never: false });
        }
    }
    return result.sort((a, b) => {
        if (a.never && !b.never) return -1;
        if (!a.never && b.never) return 1;
        return b.days - a.days || a.contact.name.localeCompare(b.contact.name, "zh-Hans-CN");
    });
}

export function interactionCount(store: InteractionStore): number {
    return store.events.length;
}

/** 统计本周 / 本月 / 近30天内有互动记录的联系人数量（按 docId 去重）。 */
export function recentInteractionCount(store: InteractionStore, range: RecentRange, today = todayString()): number {
    const from = rangeStart(range, today);
    const docIds = new Set<string>();
    for (const event of store.events) {
        if (event.date >= from && event.date <= today) docIds.add(event.docId);
    }
    return docIds.size;
}

export function kindLabel(kind: InteractionKind): string {
    return { meeting: "见面", call: "电话", voice: "语音", video: "视频", message: "消息", gift: "礼物", other: "其他" }[kind] ?? "其他";
}

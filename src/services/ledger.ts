/** 联系人往来账单：金钱、物品、人情；两个方向；保存在插件私有 JSON。 */
import type { Plugin } from "siyuan";
import { recordStoreRevision, withStoreSave } from "./storageQueue";
import { migrateStoreValue, StoreSchemaError } from "./storeSchema";
import type { LedgerCategory, LedgerDirection, LedgerEntry, LedgerStore } from "../types";
import { parseDateString, todayString } from "../domain/format";

export const LEDGER_FILE = "ledger.json";

export const LEDGER_CATEGORIES: Array<{ value: LedgerCategory; label: string }> = [
    { value: "money", label: "金钱" },
    { value: "item", label: "物品" },
    { value: "favor", label: "人情" },
];

export const LEDGER_DIRECTIONS: Array<{ value: LedgerDirection; label: string }> = [
    { value: "iOwe", label: "我欠对方" },
    { value: "theyOwe", label: "对方欠我" },
];

export function ledgerCategoryLabel(category: LedgerCategory): string {
    return LEDGER_CATEGORIES.find((item) => item.value === category)?.label ?? "其他";
}

export function ledgerDirectionLabel(direction: LedgerDirection): string {
    return LEDGER_DIRECTIONS.find((item) => item.value === direction)?.label ?? "我欠对方";
}

function normalizeDate(value: unknown): string {
    if (typeof value !== "string" || !value.trim()) return "";
    return parseDateString(value.trim()) ? value.trim() : "";
}

export function normalizeLedgerStore(raw: unknown): LedgerStore {
    let value = raw;
    if (typeof value === "string") {
        try { value = JSON.parse(value); } catch { value = null; }
    }
    const list = value && typeof value === "object" && Array.isArray((value as { entries?: unknown }).entries)
        ? (value as { entries: unknown[] }).entries
        : [];
    const entries: LedgerEntry[] = [];
    const seen = new Set<string>();
    for (const item of list) {
        if (!item || typeof item !== "object") continue;
        const record = item as Record<string, unknown>;
        const id = typeof record.id === "string" && record.id ? record.id : `ledger-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
        if (seen.has(id)) continue;
        const personDocId = typeof record.personDocId === "string" ? record.personDocId : "";
        const occurredAt = normalizeDate(record.occurredAt);
        if (!personDocId || !occurredAt) continue;
        const category: LedgerCategory = record.category === "item" || record.category === "favor" ? record.category : "money";
        const direction: LedgerDirection = record.direction === "theyOwe" ? "theyOwe" : "iOwe";
        const amount = typeof record.amount === "number" && Number.isFinite(record.amount) && record.amount >= 0 ? record.amount : 0;
        seen.add(id);
        entries.push({
            id,
            personDocId,
            category,
            direction,
            content: typeof record.content === "string" ? record.content : "",
            amount,
            occurredAt,
            dueAt: normalizeDate(record.dueAt),
            settled: record.settled === true,
            createdAt: typeof record.createdAt === "number" ? record.createdAt : Date.now(),
            updatedAt: typeof record.updatedAt === "number" ? record.updatedAt : Date.now(),
        });
    }
    entries.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.createdAt - a.createdAt);
    return { version: 1, entries };
}

export async function loadLedgerStore(plugin: Plugin): Promise<LedgerStore> {
    try {
        const raw = await plugin.loadData(LEDGER_FILE);
        const migrated = migrateStoreValue("ledger", raw, 1);
        return recordStoreRevision(normalizeLedgerStore(migrated), raw);
    } catch (error) {
        if (error instanceof StoreSchemaError) throw error;
        return { version: 1, entries: [] };
    }
}

export async function saveLedgerStore(plugin: Plugin, store: LedgerStore): Promise<void> {
    await withStoreSave(plugin, LEDGER_FILE, store, async () => {
        const result = await plugin.saveData(LEDGER_FILE, store);
        if (result && typeof result === "object" && "code" in result && (result as { code: number }).code !== 0) {
            throw new Error("往来账单保存失败");
        }
    });
}

export interface LedgerInput {
    personDocId: string;
    category: LedgerCategory;
    direction: LedgerDirection;
    content: string;
    amount: number;
    occurredAt: string;
    dueAt: string;
    settled: boolean;
}

function validate(input: LedgerInput): { occurredAt: string; dueAt: string; content: string; amount: number } {
    const content = input.content.trim();
    if (!content) throw new Error("请填写具体内容");
    const occurredAt = normalizeDate(input.occurredAt);
    if (!occurredAt) throw new Error("发生时间不能为空");
    const dueAt = normalizeDate(input.dueAt);
    if (input.dueAt && !dueAt) throw new Error("到期时间格式不正确");
    if (dueAt && dueAt < occurredAt) throw new Error("到期时间不能早于发生时间");
    const amount = Number.isFinite(input.amount) && input.amount >= 0 ? Math.round(input.amount * 100) / 100 : 0;
    return { content, occurredAt, dueAt, amount };
}

export async function addLedgerEntry(plugin: Plugin, input: LedgerInput): Promise<LedgerEntry> {
    const store = await loadLedgerStore(plugin);
    const clean = validate(input);
    const entry: LedgerEntry = {
        id: `ledger-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        personDocId: input.personDocId,
        category: input.category,
        direction: input.direction,
        ...clean,
        settled: input.settled,
        createdAt: Date.now(),
        updatedAt: Date.now(),
    };
    store.entries.push(entry);
    await saveLedgerStore(plugin, store);
    return entry;
}

export async function updateLedgerEntry(plugin: Plugin, id: string, input: LedgerInput): Promise<LedgerEntry> {
    const store = await loadLedgerStore(plugin);
    const target = store.entries.find((entry) => entry.id === id);
    if (!target) throw new Error("账单不存在，可能已被删除");
    const clean = validate(input);
    Object.assign(target, {
        category: input.category,
        direction: input.direction,
        ...clean,
        settled: input.settled,
        updatedAt: Date.now(),
    });
    await saveLedgerStore(plugin, store);
    return target;
}

export async function setLedgerSettled(plugin: Plugin, id: string, settled: boolean): Promise<void> {
    const store = await loadLedgerStore(plugin);
    const target = store.entries.find((entry) => entry.id === id);
    if (!target) throw new Error("账单不存在，可能已被删除");
    target.settled = settled;
    target.updatedAt = Date.now();
    await saveLedgerStore(plugin, store);
}

export async function removeLedgerEntry(plugin: Plugin, id: string): Promise<void> {
    const store = await loadLedgerStore(plugin);
    store.entries = store.entries.filter((entry) => entry.id !== id);
    await saveLedgerStore(plugin, store);
}

export function ledgerForPerson(store: LedgerStore, personDocId: string): LedgerEntry[] {
    return store.entries
        .filter((entry) => entry.personDocId === personDocId)
        .sort((a, b) => Number(a.settled) - Number(b.settled) || b.occurredAt.localeCompare(a.occurredAt) || b.createdAt - a.createdAt);
}

export function ledgerTotals(entries: LedgerEntry[]): { iOwe: number; theyOwe: number; overdue: number; open: number } {
    let iOwe = 0;
    let theyOwe = 0;
    let overdue = 0;
    let open = 0;
    const today = todayString();
    for (const entry of entries) {
        if (entry.settled) continue;
        open += 1;
        if (entry.direction === "iOwe") iOwe += entry.amount;
        else theyOwe += entry.amount;
        if (entry.dueAt && entry.dueAt < today) overdue += 1;
    }
    return { iOwe, theyOwe, overdue, open };
}

export function formatAmount(amount: number): string {
    return `¥${amount.toLocaleString("zh-CN", { minimumFractionDigits: amount % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
}

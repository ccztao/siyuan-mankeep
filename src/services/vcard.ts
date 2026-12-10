/** vCard 导入导出编排。 */
import type { Plugin } from "siyuan";
import type { Contact, ContactDraft, ContactsSettings } from "../types";
import type { VCardEntry } from "../domain/vcard";
import { parseVCard } from "../domain/vcard";
import { createContact } from "./contacts";

export interface VCardPreviewItem {
    entry: VCardEntry;
    duplicate: boolean;
    error?: string;
}

export interface VCardPreview {
    items: VCardPreviewItem[];
    total: number;
    duplicates: number;
    invalid: number;
}

export function previewVCard(text: string, contacts: Contact[]): VCardPreview {
    const entries = parseVCard(text);
    const names = new Set(contacts.map((contact) => contact.name.trim()));
    const items = entries.map((entry) => ({
        entry,
        duplicate: names.has(entry.name.trim()),
    }));
    return {
        items,
        total: entries.length,
        duplicates: items.filter((item) => item.duplicate).length,
        invalid: 0,
    };
}

export function entryToDraft(entry: VCardEntry): ContactDraft {
    const knownGroups = ["家人", "亲戚", "朋友", "同事", "同学", "客户", "合作", "其他"];
    const group = knownGroups.includes(entry.group) ? entry.group : "";
    const tags = [...entry.tags];
    if (entry.group && !group && !tags.includes(entry.group)) tags.unshift(entry.group);
    return {
        name: entry.name,
        englishName: entry.englishName,
        phone: entry.phone,
        email: entry.email,
        wechat: "",
        birthday: entry.birthday,
        isLunar: entry.isLunar,
        group,
        tags,
        org: entry.org,
        title: entry.title,
        relationship: entry.relationship,
        address: entry.address,
        city: entry.city,
        nativePlace: entry.nativePlace,
        hobbies: entry.hobbies,
        financial: entry.financial,
        carPlate: entry.carPlate,
        carBrand: entry.carBrand,
        taboos: entry.taboos,
        note: entry.note,
        relatedItemIds: [],
    };
}

export interface ImportResult {
    created: number;
    skipped: number;
    failed: Array<{ name: string; message: string }>;
}

export async function importVCard(
    plugin: Plugin,
    settings: ContactsSettings,
    items: VCardPreviewItem[],
    options: { skipDuplicates: boolean; onProgress?: (done: number, total: number, name: string) => void },
): Promise<ImportResult> {
    const result: ImportResult = { created: 0, skipped: 0, failed: [] };
    let done = 0;
    for (const item of items) {
        done += 1;
        if (options.skipDuplicates && item.duplicate) {
            result.skipped += 1;
            options.onProgress?.(done, items.length, item.entry.name);
            continue;
        }
        try {
            await createContact(settings, entryToDraft(item.entry));
            result.created += 1;
        } catch (error) {
            result.failed.push({ name: item.entry.name, message: error instanceof Error ? error.message : String(error) });
        }
        options.onProgress?.(done, items.length, item.entry.name);
    }
    return result;
}

export async function importFromText(plugin: Plugin, settings: ContactsSettings, text: string, contacts: Contact[], options: { skipDuplicates: boolean; onProgress?: (done: number, total: number, name: string) => void }): Promise<ImportResult> {
    const preview = previewVCard(text, contacts);
    return importVCard(plugin, settings, preview.items, options);
}

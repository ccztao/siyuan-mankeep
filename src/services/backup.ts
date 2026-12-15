/** 把插件私有数据镜像到普通思源文档，卸载插件不会删除这份备份。 */
import type { AnniversaryStore, ContactsSettings, InteractionStore, LedgerStore, MembershipStore, OrganizationStore } from "../types";
import { createDocWithMd, findDocsByName, getDocKramdown, updateDocMarkdown } from "../api/kernel";
import { storageDocPath, storagePrefix } from "./workspace";
import { normalizeInteractionStore } from "./data";
import { normalizeMembershipStore, normalizeOrganizationStore } from "./organizations";
import { normalizeAnniversaryStore } from "./anniversaries";
import { normalizeLedgerStore } from "./ledger";
import { normalizeHomeGeo, type HomeGeoStore } from "./homeGeo";

export const BACKUP_DOC_TITLE = "人脉数据备份";

export interface BackupPayload {
    version: 1;
    savedAt: string;
    settings: ContactsSettings;
    interactions: InteractionStore;
    organizations: OrganizationStore;
    memberships: MembershipStore;
    anniversaries: AnniversaryStore;
    ledger: LedgerStore;
    homeGeo: HomeGeoStore;
}

function backupMarkdown(payload: BackupPayload): string {
    return [
        `# ${BACKUP_DOC_TITLE}`,
        "",
        "> 这份文档由「人脉」插件自动维护，保存互动记录、组织档案和组织经历。",
        "> 删除插件或插件私有数据后，这份文档仍会留在思源里，可在「设置 → 数据出口」恢复。",
        "",
        "```json",
        JSON.stringify(payload, null, 2),
        "```",
        "",
    ].join("\n");
}

export function isBackupPayloadShape(value: unknown): value is BackupPayload {
    if (!value || typeof value !== "object") return false;
    const record = value as Record<string, unknown>;
    return Boolean(record.settings && typeof record.settings === "object" && !Array.isArray(record.settings));
}

export function backupSummary(payload: BackupPayload): string {
    return `${payload.interactions.events.length} 条互动 · ${payload.organizations.organizations.length} 个组织 · ${payload.memberships.memberships.length} 段经历 · ${payload.anniversaries.anniversaries.length} 个纪念日 · ${payload.ledger.entries.length} 条账单`;
}

export function parseBackup(text: string): BackupPayload | null {
    const match = text.match(/```json\s*([\s\S]*?)```/i) ?? text.match(/```\s*([\s\S]*?)```/);
    if (!match) return null;
    try {
        const raw = JSON.parse(match[1]) as Partial<BackupPayload>;
        if (!raw || typeof raw !== "object") return null;
        const payload: BackupPayload = {
            version: 1,
            savedAt: typeof raw.savedAt === "string" ? raw.savedAt : "",
            settings: raw.settings as ContactsSettings,
            interactions: normalizeInteractionStore(raw.interactions),
            organizations: normalizeOrganizationStore(raw.organizations),
            memberships: normalizeMembershipStore(raw.memberships),
            anniversaries: normalizeAnniversaryStore(raw.anniversaries),
            ledger: normalizeLedgerStore(raw.ledger),
            homeGeo: normalizeHomeGeo(raw.homeGeo),
        };
        return isBackupPayloadShape(payload) ? payload : null;
    } catch {
        return null;
    }
}

async function findBackupDoc(settings: ContactsSettings) {
    const prefix = storagePrefix(settings);
    const docs = await findDocsByName(settings.notebookId, BACKUP_DOC_TITLE);
    return docs.find((doc) => !prefix || (doc.hpath ?? "").startsWith(`${prefix}/`)) ?? null;
}

/** 只创建尚不存在的备份文档；已有备份时绝不覆盖。用于首次启动。 */
export async function ensureBackup(settings: ContactsSettings, payload: BackupPayload): Promise<boolean> {
    const existing = await findBackupDoc(settings);
    if (existing) return false;
    await createDocWithMd(settings.notebookId, storageDocPath(settings, BACKUP_DOC_TITLE), backupMarkdown(payload));
    return true;
}

export async function writeBackup(settings: ContactsSettings, payload: BackupPayload): Promise<void> {
    const body = backupMarkdown(payload);
    const existing = await findBackupDoc(settings);
    if (existing) {
        await updateDocMarkdown(existing.id, body);
    } else {
        await createDocWithMd(settings.notebookId, storageDocPath(settings, BACKUP_DOC_TITLE), body);
    }
}

export async function readBackup(settings: ContactsSettings): Promise<BackupPayload | null> {
    const doc = await findBackupDoc(settings);
    if (!doc) return null;
    return parseBackup(await getDocKramdown(doc.id));
}

/** 本地启动/错误诊断记录。仅写入插件私有数据，不上传任何服务器。 */
import type { Plugin } from "siyuan";

const FILE = "diagnostics.json";
export interface DiagnosticEntry {
    at: string;
    message: string;
    detail?: string;
}

const entries: DiagnosticEntry[] = [];
const MAX_ENTRIES = 120;

export function recordDiagnostic(message: string, detail = ""): void {
    entries.push({ at: new Date().toISOString(), message, detail });
    if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
}

export function clearDiagnostics(): void {
    entries.length = 0;
}

export function getDiagnostics(): DiagnosticEntry[] {
    return entries.map((entry) => ({ ...entry }));
}

export function getDiagnosticReport(): string {
    const lines = [
        `Mankeep diagnostics · ${new Date().toISOString()}`,
        `navigator: ${typeof navigator !== "undefined" ? navigator.userAgent : "unknown"}`,
        "",
        ...entries.map((entry) => `${entry.at} ${entry.message}${entry.detail ? ` · ${entry.detail}` : ""}`),
    ];
    return lines.join("\n");
}

export async function restoreDiagnostics(plugin: Plugin): Promise<void> {
    try {
        const raw = await plugin.loadData(FILE);
        const list = raw && typeof raw === "object" && Array.isArray((raw as { entries?: unknown }).entries)
            ? (raw as { entries: DiagnosticEntry[] }).entries
            : [];
        entries.length = 0;
        for (const item of list.slice(-MAX_ENTRIES)) {
            if (item && typeof item.at === "string" && typeof item.message === "string") entries.push({ at: item.at, message: item.message, detail: typeof item.detail === "string" ? item.detail : "" });
        }
    } catch {
        // 诊断读取失败不能影响启动。
    }
}

export async function persistDiagnostics(plugin: Plugin): Promise<void> {
    try {
        await plugin.saveData(FILE, { entries: entries.slice(-60) });
    } catch {
        // 诊断写入失败不能影响启动。
    }
}

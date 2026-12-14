/** 本地启动/错误诊断记录。仅保存在当前页面内存中，不上传任何服务器。 */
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

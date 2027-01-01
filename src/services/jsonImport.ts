/** 对插件导出的 JSON 备份做只读结构检查，不修改任何数据。 */
export interface JsonImportCounts {
    contacts: number;
    organizations: number;
    memberships: number;
    interactions: number;
    anniversaries: number;
    ledger: number;
}

export interface JsonImportPreview {
    valid: boolean;
    errors: string[];
    version: number | null;
    exportedAt: string;
    counts: JsonImportCounts;
    warnings: string[];
}

const EMPTY_COUNTS: JsonImportCounts = { contacts: 0, organizations: 0, memberships: 0, interactions: 0, anniversaries: 0, ledger: 0 };

export function previewJsonExport(text: string): JsonImportPreview {
    const errors: string[] = [];
    const warnings: string[] = [];
    let raw: unknown;
    try {
        raw = JSON.parse(text);
    } catch {
        return { valid: false, errors: ["JSON 格式无效，请确认文件内容是完整的 JSON。"], version: null, exportedAt: "", counts: { ...EMPTY_COUNTS }, warnings };
    }
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return { valid: false, errors: ["JSON 顶层必须是对象。"], version: null, exportedAt: "", counts: { ...EMPTY_COUNTS }, warnings };
    }
    const record = raw as Record<string, unknown>;
    const version = typeof record.version === "number" ? record.version : null;
    if (version === null) errors.push("缺少 version 字段。");
    else if (version !== 1) errors.push(`不支持的导出格式版本：${version}（当前仅支持 version 1）。`);
    if (!record.settings || typeof record.settings !== "object" || Array.isArray(record.settings)) errors.push("缺少有效的 settings 对象。");
    const listKeys = ["contacts", "organizations", "memberships", "interactions", "anniversaries", "ledger"] as const;
    const counts = { ...EMPTY_COUNTS };
    for (const key of listKeys) {
        if (!Array.isArray(record[key])) { errors.push(`${key} 必须是数组。`); continue; }
        counts[key] = (record[key] as unknown[]).length;
    }
    if (version === 1 && Array.isArray(record.interactions) && record.interactions.some((item) => !item || typeof item !== "object" || typeof (item as { id?: unknown }).id !== "string")) warnings.push("部分互动记录缺少 id，导入时可能被跳过。");
    if (version === 1 && Array.isArray(record.contacts) && record.contacts.some((item) => !item || typeof item !== "object" || typeof (item as { docId?: unknown }).docId !== "string")) warnings.push("部分联系人缺少 docId，导入时可能无法与既有联系人匹配。");
    return { valid: errors.length === 0, errors, version, exportedAt: typeof record.exportedAt === "string" ? record.exportedAt : "", counts, warnings };
}

/** 插件包名从 siyuan-renmai 迁移到 siyuan-mankeep 时，自动接管旧私有数据。 */
import type { Plugin } from "siyuan";

const LEGACY_NAME = "siyuan-renmai";
const MARKER_FILE = "legacy-migration.json";
const FILES = [
    "settings.json",
    "interactions.json",
    "ui.json",
    "organizations.json",
    "memberships.json",
    "anniversaries.json",
    "ledger.json",
];

async function readFile(path: string): Promise<string | null> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    try {
        const response = await fetch("/api/file/getFile", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ path }),
            signal: controller.signal,
        });
        if (!response.ok || response.status === 202) return null;
        return await response.text();
    } catch {
        return null;
    } finally {
        window.clearTimeout(timer);
    }
}

export async function migrateLegacyData(plugin: Plugin): Promise<void> {
    try {
        if (await plugin.loadData(MARKER_FILE)) return;
    } catch {
        // 没有标记时继续做一次兼容性探测。
    }
    // 每个文件互相独立，并行探测旧目录，避免启动时串行等待多次文件读取。
    await Promise.all(FILES.map(async (file) => {
        try {
            const current = await readFile(`/data/storage/petal/${plugin.name}/${file}`);
            if (current !== null) return;
            const legacy = await readFile(`/data/storage/petal/${LEGACY_NAME}/${file}`);
            if (legacy === null || !legacy.trim()) return;
            await plugin.saveData(file, JSON.parse(legacy));
        } catch {
            // 迁移是尽力而为；失败时保留原有初始化/备份恢复路径。
        }
    }));
    try {
        await plugin.saveData(MARKER_FILE, { checkedAt: new Date().toISOString() });
    } catch {
        // 标记写入失败时下次启动最多再探测一次。
    }
}

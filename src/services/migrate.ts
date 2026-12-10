/** 插件包名从 siyuan-renmai 迁移到 siyuan-mankeep 时，自动接管旧私有数据。 */
import type { Plugin } from "siyuan";

const LEGACY_NAME = "siyuan-renmai";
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
    for (const file of FILES) {
        try {
            const current = await readFile(`/data/storage/petal/${plugin.name}/${file}`);
            if (current !== null) continue;
            const legacy = await readFile(`/data/storage/petal/${LEGACY_NAME}/${file}`);
            if (legacy === null || !legacy.trim()) continue;
            await plugin.saveData(file, JSON.parse(legacy));
        } catch {
            // 迁移是尽力而为；失败时保留原有初始化/备份恢复路径。
        }
    }
}

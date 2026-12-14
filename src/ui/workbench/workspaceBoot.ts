import type { Plugin } from "siyuan";
import type { ContactsSettings } from "../../types";
import {
    checkWorkspace, initializeWorkspace, repairWorkspace, workspaceAnchorExists, type WorkspaceHealth,
} from "../../services/workspace";

export interface WorkspaceBootResult {
    settings: ContactsSettings;
    health: WorkspaceHealth;
}

export function detectWithTimeout<T>(promise: Promise<T>, fallback: T): Promise<T> {
    return Promise.race([
        promise,
        new Promise<T>((resolve) => window.setTimeout(() => resolve(fallback), 10_000)),
    ]);
}

/** 检测旧宿主文档/旧数据库；不存在时初始化新工作区。 */
export async function ensureWorkspace(
    plugin: Plugin,
    loaded: ContactsSettings,
    onStatus: (message: string) => void,
    onHint: (message: string | null) => void,
): Promise<WorkspaceBootResult> {
    onHint("正在检查工作区…");
    const anchorAlive = await detectWithTimeout(workspaceAnchorExists(loaded), false);
    onHint(null);
    let healthTimedOut = false;
    let initialHealth: WorkspaceHealth;
    if (!anchorAlive) {
        initialHealth = { ok: false, missing: [], extra: [], hostExists: false, message: "10 秒内未找到旧宿主文档" };
    } else {
        onHint("正在检查联系人数据库…");
        const checked = await detectWithTimeout(checkWorkspace(loaded), null);
        onHint(null);
        healthTimedOut = checked === null;
        initialHealth = checked ?? { ok: false, missing: [], extra: [], hostExists: true, message: "10 秒内未读到旧数据库" };
    }
    let settings = loaded;
    if (!initialHealth.ok) {
        if (initialHealth.hostExists && initialHealth.missing.length) {
            onStatus("正在修复工作区字段…");
            settings = await repairWorkspace(plugin, loaded);
            initialHealth = await checkWorkspace(settings);
        } else {
            onStatus(anchorAlive && !healthTimedOut
                ? "未找到旧宿主文档，正在初始化工作区…"
                : anchorAlive
                    ? "10 秒内未读到旧数据库，正在新建工作区…"
                    : "未找到旧宿主文档，正在新建工作区…");
            settings = await initializeWorkspace(plugin, loaded.notebookName, onStatus, loaded.parentPath ?? "");
            onStatus("正在检查新工作区…");
            initialHealth = await checkWorkspace(settings);
        }
    }
    return { settings, health: initialHealth };
}

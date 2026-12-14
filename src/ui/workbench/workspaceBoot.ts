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
    return new Promise<T>((resolve, reject) => {
        let settled = false;
        const timer = window.setTimeout(() => {
            if (settled) return;
            settled = true;
            resolve(fallback);
        }, 10_000);
        promise.then(
            (value) => {
                if (settled) return;
                settled = true;
                window.clearTimeout(timer);
                resolve(value);
            },
            (error) => {
                if (settled) return;
                settled = true;
                window.clearTimeout(timer);
                reject(error);
            },
        );
    });
}

/** 检测旧宿主文档/旧数据库；不存在时初始化新工作区。 */
export async function ensureWorkspace(
    plugin: Plugin,
    loaded: ContactsSettings,
    onStatus: (message: string) => void,
    onHint: (message: string | null) => void,
): Promise<WorkspaceBootResult> {
    onHint("正在检查工作区…");
    const anchorAlive = await detectWithTimeout(workspaceAnchorExists(loaded), null);
    onHint(null);
    if (anchorAlive === null) {
        throw new Error("查找旧宿主文档超过 10 秒，无法确认旧工作区是否存在；请重试或手动新建工作区");
    }
    let initialHealth: WorkspaceHealth;
    if (!anchorAlive) {
        initialHealth = { ok: false, missing: [], extra: [], hostExists: false, message: "未找到旧宿主文档" };
    } else {
        onHint("正在检查联系人数据库…");
        const checked = await detectWithTimeout(checkWorkspace(loaded), null);
        onHint(null);
        if (checked === null) {
            throw new Error("读取旧数据库超过 10 秒，无法确认旧工作区是否存在；请重试或手动新建工作区");
        }
        initialHealth = checked;
    }
    let settings = loaded;
    if (!initialHealth.ok) {
        if (initialHealth.hostExists && initialHealth.missing.length) {
            onStatus("正在修复工作区字段…");
            settings = await repairWorkspace(plugin, loaded);
            initialHealth = await checkWorkspace(settings);
        } else {
            onStatus(anchorAlive
                ? "未找到旧数据库，正在初始化工作区…"
                : "未找到旧宿主文档，正在初始化工作区…");
            const initialized = await initializeWorkspace(plugin, loaded.notebookName, onStatus, loaded.parentPath ?? "");
            // 新建锚点时保留用户原有偏好，不能因为重建工作区把 Key、本人或提醒设置清空。
            settings = {
                ...initialized,
                selfDocId: loaded.selfDocId,
                staleDays: loaded.staleDays,
                birthdayWindowDays: loaded.birthdayWindowDays,
                amapKey: loaded.amapKey,
                mapDefaultRegion: loaded.mapDefaultRegion,
            };
            onStatus("正在检查新工作区…");
            initialHealth = await checkWorkspace(settings);
        }
    }
    return { settings, health: initialHealth };
}

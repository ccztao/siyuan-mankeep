import type { Plugin } from "siyuan";

/** 串行化同一窗口内对同一份插件 JSON 的写入；可用时同时使用 Web Locks 跨标签页加锁。 */
const queues = new Map<string, Promise<void>>();
const REVISION = Symbol("mankeep.storeRevision");
export const STORAGE_CONFLICT_MESSAGE = "数据已在其他窗口更新，请刷新后重试";

export function isStorageConflict(error: unknown): boolean {
    return (error instanceof Error ? error.message : String(error)).includes(STORAGE_CONFLICT_MESSAGE);
}

function stableStringify(value: unknown): string {
    if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
    if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
    const record = value as Record<PropertyKey, unknown>;
    const keys = Object.keys(record).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(",")}}`;
}

/** 记录加载时的内容指纹；保存时如果文件已被其他窗口改动，就拒绝覆盖。 */
export function recordStoreRevision<T extends object>(store: T, raw: unknown): T {
    (store as Record<PropertyKey, unknown>)[REVISION] = stableStringify(raw ?? null);
    return store;
}

/** 回滚等受控操作：忘记加载时指纹，避免用恢复前的版本触发冲突检查。 */
export function forgetStoreRevision<T extends object>(store: T): T {
    delete (store as Record<PropertyKey, unknown>)[REVISION];
    return store;
}

export function enqueueStorageTask<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = queues.get(key) ?? Promise.resolve();
    const run = previous.catch(() => undefined).then(task);
    const tail = run.then(() => undefined, () => undefined);
    queues.set(key, tail);
    void tail.finally(() => {
        if (queues.get(key) === tail) queues.delete(key);
    });
    return run;
}

export async function withStorageLock<T>(key: string, task: () => Promise<T>): Promise<T> {
    const run = () => enqueueStorageTask(key, task);
    const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
    if (locks?.request) return locks.request(`mankeep:storage:${key}`, run);
    return run();
}

/** 在一次加锁的保存中检查版本，成功后更新当前对象的内容指纹。 */
export async function withStoreSave<T extends object>(
    plugin: Plugin,
    file: string,
    store: T,
    write: () => Promise<void>,
): Promise<void> {
    await withStorageLock(file, async () => {
        const base = (store as Record<PropertyKey, unknown>)[REVISION];
        if (typeof base === "string") {
            const current = await plugin.loadData(file);
            if (stableStringify(current ?? null) !== base) {
                throw new Error(STORAGE_CONFLICT_MESSAGE);
            }
        }
        await write();
        (store as Record<PropertyKey, unknown>)[REVISION] = stableStringify(store);
    });
}

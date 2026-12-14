/** 串行化同一窗口内对同一份插件 JSON 的写入；可用时同时使用 Web Locks 跨标签页加锁。 */
const queues = new Map<string, Promise<void>>();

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

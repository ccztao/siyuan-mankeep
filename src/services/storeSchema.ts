/** 插件 JSON 存储的 schema 版本基础。当前所有存储版本为 1；后续升级在这里注册迁移。 */
export class StoreSchemaError extends Error {
    constructor(public readonly store: string, public readonly version: number, public readonly supported: number) {
        super(`${store} 数据版本 ${version} 高于当前插件支持的版本 ${supported}，请升级插件`);
        this.name = "StoreSchemaError";
    }
}

export type StoreMigration = (value: Record<string, unknown>) => Record<string, unknown>;

export function migrateStoreValue(
    store: string,
    raw: unknown,
    supportedVersion: number,
    migrations: Record<number, StoreMigration> = {},
): unknown {
    let value = raw;
    if (typeof value === "string") {
        try { value = JSON.parse(value); } catch { return value; }
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    const record = value as Record<string, unknown>;
    let version = typeof record.version === "number" && Number.isInteger(record.version) ? record.version : 1;
    if (version > supportedVersion) throw new StoreSchemaError(store, version, supportedVersion);
    while (version < supportedVersion) {
        const migration = migrations[version];
        if (!migration) throw new Error(`${store} 缺少版本 ${version} → ${version + 1} 的迁移`);
        const next = migration(record);
        if (!next || typeof next !== "object" || Array.isArray(next)) throw new Error(`${store} 迁移结果不是对象`);
        value = next;
        version = typeof next.version === "number" ? next.version : version + 1;
    }
    return value;
}

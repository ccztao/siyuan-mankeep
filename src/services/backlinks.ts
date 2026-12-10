import { querySql } from "../api/kernel";

const TTL_MS = 30_000;
const cache = new Map<string, { count: number; at: number }>();

/**
 * 批量统计联系人文档的反链。
 * 只查一次 refs，并且排除 Mankeep 自己的备份文档，避免备份内容虚增计数。
 */
export async function loadBacklinkCounts(docIds: string[], force = false): Promise<Record<string, number>> {
    const ids = [...new Set(docIds.filter(Boolean))];
    if (!ids.length) return {};
    const now = Date.now();
    const result: Record<string, number> = {};
    const missing: string[] = [];
    for (const id of ids) {
        const hit = cache.get(id);
        if (!force && hit && now - hit.at < TTL_MS) result[id] = hit.count;
        else missing.push(id);
    }
    if (!missing.length) return result;
    const quoted = missing.map((id) => `'${id.replace(/'/g, "''")}'`).join(",");
    const rows = await querySql<{ root_id: string; n: number }>(`
        SELECT def_block_root_id AS root_id, COUNT(*) AS n
        FROM refs
        WHERE def_block_root_id IN (${quoted})
          AND root_id <> def_block_root_id
          AND root_id NOT IN (
              SELECT id FROM blocks WHERE type = 'd' AND content LIKE '%人脉数据备份%'
          )
        GROUP BY def_block_root_id
    `);
    const fresh = new Map((rows || []).map((row) => [row.root_id, Number(row.n) || 0]));
    for (const id of missing) {
        const count = fresh.get(id) ?? 0;
        cache.set(id, { count, at: now });
        result[id] = count;
    }
    return result;
}

export interface BacklinkDetail {
    refId: string;
    sourceDocId: string;
    sourceBlockId: string;
    sourceTitle: string;
    sourceText: string;
}

/** 读取某位联系人的反链来源文档，用于反链徽标的展开面板。 */
export async function loadBacklinkDetails(docId: string): Promise<BacklinkDetail[]> {
    if (!docId) return [];
    const id = docId.replace(/'/g, "''");
    const rows = await querySql<{ ref_id: string; source_doc_id: string; source_block_id: string; source_title: string; source_text: string }>(`
        SELECT r.id AS ref_id,
               r.root_id AS source_doc_id,
               r.block_id AS source_block_id,
               COALESCE(s.content, '') AS source_title,
               COALESCE(b.content, '') AS source_text
        FROM refs r
        JOIN blocks s ON s.id = r.root_id
        LEFT JOIN blocks b ON b.id = r.block_id
        WHERE r.def_block_root_id = '${id}'
          AND r.root_id <> r.def_block_root_id
          AND r.root_id NOT IN (
              SELECT id FROM blocks WHERE type = 'd' AND content LIKE '%人脉数据备份%'
          )
        ORDER BY r.id DESC
    `);
    return (rows || [])
        .filter((row) => Boolean(row.ref_id && row.source_doc_id))
        .map((row) => ({
            refId: row.ref_id,
            sourceDocId: row.source_doc_id,
            sourceBlockId: row.source_block_id,
            sourceTitle: row.source_title || "未命名文档",
            sourceText: (row.source_text || "").replace(/\s+/g, " ").trim(),
        }));
}

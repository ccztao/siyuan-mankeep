import type { BackupPayload } from "../../services/backup";
import type {
    AnniversaryStore, ContactsSettings, InteractionStore, LedgerStore, MembershipStore, Organization, OrgMembership,
} from "../../types";
import type { HomeGeoStore } from "../../services/homeGeo";

export interface BackupSnapshot {
    settings: ContactsSettings;
    interactions: InteractionStore;
    organizations: Organization[];
    memberships: OrgMembership[];
    anniversaries: AnniversaryStore;
    ledger: LedgerStore;
    homeGeo: HomeGeoStore;
}

/** 构造「人脉数据备份」文档的纯数据快照，便于测试和复用。 */
export function buildBackupPayload(snapshot: BackupSnapshot, savedAt = new Date().toISOString()): BackupPayload {
    return {
        version: 1,
        savedAt,
        settings: snapshot.settings,
        interactions: snapshot.interactions,
        organizations: { version: 1, organizations: snapshot.organizations },
        memberships: { version: 1, memberships: snapshot.memberships },
        anniversaries: snapshot.anniversaries,
        ledger: snapshot.ledger,
        homeGeo: snapshot.homeGeo,
    };
}

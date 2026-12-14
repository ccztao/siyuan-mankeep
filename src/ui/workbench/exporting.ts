import type { Anniversary, Contact, ContactsSettings, Interaction, LedgerEntry, OrgMembership, Organization } from "../../types";
import { contactsToVCard, downloadText } from "../../domain/vcard";
import { todayString } from "../../domain/format";

export interface JsonExportSnapshot {
    settings: ContactsSettings;
    contacts: Contact[];
    organizations: Organization[];
    memberships: OrgMembership[];
    interactions: Interaction[];
    anniversaries: Anniversary[];
    ledger: LedgerEntry[];
}

export function buildJsonExport(snapshot: JsonExportSnapshot, exportedAt = new Date().toISOString()) {
    return {
        version: 1,
        exportedAt,
        settings: snapshot.settings,
        contacts: snapshot.contacts,
        organizations: snapshot.organizations,
        memberships: snapshot.memberships,
        interactions: snapshot.interactions,
        anniversaries: snapshot.anniversaries,
        ledger: snapshot.ledger,
    };
}

export function downloadVCard(contacts: Contact[]): boolean {
    if (!contacts.length) return false;
    downloadText(`人脉-${todayString()}.vcf`, contactsToVCard(contacts), "text/vcard;charset=utf-8");
    return true;
}

export function downloadJsonExport(snapshot: JsonExportSnapshot): void {
    const payload = buildJsonExport(snapshot);
    downloadText(`人脉备份-${todayString()}.json`, JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
}

<script lang="ts">
    import type { Contact, OrgMembership, Organization } from "../../types";
    import { isActiveStatus, ORG_KINDS, orgKindLabel } from "../../services/organizations";
    import { mapMarkerUrl, mapProviderLabel, mapSearchUrl } from "../../services/geocode";
    import type { MapProvider } from "../../services/data";
    import { MapPin } from "@lucide/svelte";
    import Select from "../components/Select.svelte";

    export let organizations: Organization[] = [];
    export let query = "";
    export let contacts: Contact[] = [];
    export let memberships: OrgMembership[] = [];
    export let onOpenOrg: (org: Organization) => void = () => {};
    export let onCreate: () => void = () => {};
    export let onClearFilters: () => void = () => {};
    export let mapProvider: MapProvider = "amap";

    let kind = "";
    let sortMode: "name" | "recent" = "name";
    let sortDirection: "asc" | "desc" = "asc";

    $: kindChoices = [{ value: "", label: "全部类型" }, ...ORG_KINDS.map((option) => ({ value: option.value, label: option.label }))];
    const sortChoices = [
        { value: "name", label: "按名称" },
        { value: "recent", label: "最近添加" },
    ];
    $: filtered = organizations
        .filter((org) => {
            if (kind && org.kind !== kind) return false;
            const value = query.trim().toLowerCase();
            if (!value) return true;
            return org.name.toLowerCase().includes(value) || org.shortName.toLowerCase().includes(value) || orgKindLabel(org.kind).includes(value) || org.address.toLowerCase().includes(value) || org.note.toLowerCase().includes(value);
        })
        .sort((a, b) => {
            const result = sortMode === "recent"
                ? a.createdAt - b.createdAt
                : a.name.localeCompare(b.name, "zh-Hans-CN");
            return sortDirection === "asc" ? result : -result;
        });

    function memberRows(org: Organization, memberships: OrgMembership[], contacts: Contact[]): Array<{ membership: OrgMembership; contact: Contact }> {
        return memberships
            .filter((membership) => membership.orgId === org.id)
            .map((membership) => ({ membership, contact: contacts.find((contact) => contact.docId === membership.personDocId) }))
            .filter((row): row is { membership: OrgMembership; contact: Contact } => Boolean(row.contact))
            .sort((a, b) => {
                const rank = (row: { membership: OrgMembership }) => row.membership.status === "current" ? 0 : 1;
                return rank(a) - rank(b) || a.contact.name.localeCompare(b.contact.name, "zh-Hans-CN");
            });
    }

    function uniqueMembers(rows: Array<{ contact: Contact }>): Contact[] {
        return [...new Map(rows.map((row) => [row.contact.docId, row.contact])).values()];
    }

    function mapUrl(org: Organization): string {
        const geoMatches = !org.mapAddress || org.mapAddress === org.address.trim();
        if (geoMatches && typeof org.mapLng === "number" && typeof org.mapLat === "number") {
            return mapMarkerUrl(mapProvider, { lng: org.mapLng, lat: org.mapLat });
        }
        return mapSearchUrl(mapProvider, org.address);
    }
</script>

<div class="rm-page">
    <div class="rm-toolbar">
        <Select value={kind} options={kindChoices} ariaLabel="按组织类型筛选" onchange={(next) => (kind = next)} />
        <Select value={sortMode} options={sortChoices} ariaLabel="组织排序" onchange={(next) => (sortMode = next)} />
        <div class="rm-segmented" aria-label="排序方向">
            <button type="button" class:active={sortDirection === "asc"} on:click={() => (sortDirection = "asc")}>正序</button>
            <button type="button" class:active={sortDirection === "desc"} on:click={() => (sortDirection = "desc")}>倒序</button>
        </div>
        <div class="rm-topbar-spacer"></div>
        <span class="rm-hint">{filtered.length} / {organizations.length} 个组织</span>
    </div>

    <p class="rm-org-desc">学校、单位、政府、团体都放在这里。组织可以独立创建、编辑，再从联系人里记录带时间和状态的经历。</p>

    {#if organizations.length === 0}
        <div class="rm-empty">
            <div class="rm-empty-mark">▦</div>
            <strong>还没有组织</strong>
            <p>新建一个学校、单位或团体，再从联系人里添加成员和经历。组织独立存在，不会创建人物文档。</p>
            <button class="rm-btn rm-btn-primary" type="button" on:click={onCreate} style="margin-top:10px">新建组织</button>
        </div>
    {:else if filtered.length === 0}
        <div class="rm-empty">
            <div class="rm-empty-mark">⌕</div>
            <strong>没有匹配的组织</strong>
            <p>换个关键词，或切换组织类型。</p>
            <button class="rm-btn" type="button" on:click={() => { kind = ""; onClearFilters(); }} style="margin-top:10px">清空搜索与筛选</button>
        </div>
    {:else}
        <div class="rm-org-grid">
            {#each filtered as org (org.id)}
                {@const rows = memberRows(org, memberships, contacts)}
                {@const unique = uniqueMembers(rows)}
                {@const current = rows.filter((row) => isActiveStatus(row.membership.status)).length}
                <div class="rm-org-card" role="button" tabindex="0" on:click={() => onOpenOrg(org)} on:keydown={(event) => event.key === "Enter" && onOpenOrg(org)}>
                    <div class="rm-org-card-head">
                        {#if org.logo}
                            <img class="rm-org-logo" src={org.logo} alt={`${org.name} Logo`} />
                        {:else}
                            <div class="rm-org-mark">{(org.shortName || org.name).slice(0, 1)}</div>
                        {/if}
                        <div style="min-width:0;flex:1">
                            <div class="rm-org-name">{org.name}</div>
                            <div class="rm-org-meta">{org.shortName ? `${org.shortName} · ` : ""}{orgKindLabel(org.kind)} · {unique.length} 人</div>
                        </div>
                    </div>
                    {#if org.address}
                        <a class="rm-org-address" href={mapUrl(org)} target="_blank" rel="noopener noreferrer" title={`在${mapProviderLabel(mapProvider)}中打开`} aria-label={`在${mapProviderLabel(mapProvider)}中打开 ${org.name} 的地址`} on:click|stopPropagation>
                            <MapPin size={12} strokeWidth={1.9} />
                            <span>{org.address}</span>
                        </a>
                    {/if}
                    {#if org.note}<div class="rm-org-note">{org.note}</div>{/if}
                    <div class="rm-org-members">
                        {#each unique.slice(0, 8) as member (member.itemId)}
                            <span class="rm-org-member">{member.name}</span>
                        {/each}
                        {#if unique.length > 8}<span class="rm-chip">+{unique.length - 8}</span>{/if}
                        {#if rows.length === 0}<span class="rm-hint">还没有成员</span>{/if}
                    </div>
                    <div class="rm-org-foot">
                        <span class="rm-hint">{rows.length} 段经历</span>
                        <span class="rm-chip primary">{current} 位当前</span>
                    </div>
                </div>
            {/each}
        </div>
    {/if}
</div>

<script lang="ts">
    import type { Contact, OrgMembership, Organization } from "../../types";
    import { isActiveStatus } from "../../services/organizations";
    import { geocodeForAmap, mapMarkerUrl, mapProviderLabel, mapSearchUrl } from "../../services/geocode";
    import type { MapProvider } from "../../services/data";
    import { Building2, ExternalLink, Home, MapPin } from "@lucide/svelte";
    import GlobalMap from "../components/GlobalMap.svelte";
    import { addressMatchesRegion } from "../../services/regions";

    export let contacts: Contact[] = [];
    export let query = "";
    export let organizations: Organization[] = [];
    export let memberships: OrgMembership[] = [];
    export let onOpenContact: (contact: Contact) => void = () => {};
    export let onOpenOrg: (orgId: string) => void = () => {};
    export let mapProvider: MapProvider = "amap";
    export let mapDefaultRegion = "";
    export let onResolveHomeGeo: (docIds: string[], point: { lng: number; lat: number }, address: string) => Promise<void> = async () => {};
    export let onResolveWorkGeo: (orgId: string, point: { lng: number; lat: number }, address: string) => Promise<void> = async () => {};
    export let onClearFilters: () => void = () => {};

    interface AddressGroup {
        id: string;
        kind: "home" | "work";
        address: string;
        orgName: string;
        orgId?: string;
        mapLng?: number;
        mapLat?: number;
        contacts: Contact[];
    }

    let filter: "all" | "home" | "work" = "all";
    let scopeMode: "all" | "default" = mapDefaultRegion ? "default" : "all";
    let opening = "";
    let mapHint = "";

    function normalizeAddress(address: string): string {
        return address.trim().replace(/\s+/g, " ").toLowerCase();
    }

    function buildGroups(contactList: Contact[], orgList: Organization[], membershipList: OrgMembership[]): AddressGroup[] {
        const orgById = new Map(orgList.map((org) => [org.id, org]));
        const homeGroups = new Map<string, AddressGroup>();
        const workGroups = new Map<string, AddressGroup>();

        for (const contact of contactList) {
            const homeAddress = contact.address.trim();
            if (homeAddress) {
                const key = normalizeAddress(homeAddress);
                const group = homeGroups.get(key) ?? { id: `home:${key}`, kind: "home" as const, address: homeAddress, orgName: "", contacts: [] };
                if (!group.contacts.some((item) => item.docId === contact.docId)) group.contacts.push(contact);
                if (group.mapLng === undefined && group.mapLat === undefined && typeof contact.homeLng === "number" && typeof contact.homeLat === "number" && contact.homeMapAddress === homeAddress) {
                    group.mapLng = contact.homeLng;
                    group.mapLat = contact.homeLat;
                }
                homeGroups.set(key, group);
            }

            const activeOrgs = new Set<string>();
            for (const membership of membershipList) {
                if (membership.personDocId !== contact.docId || !isActiveStatus(membership.status)) continue;
                const org = orgById.get(membership.orgId);
                if (!org?.address?.trim() || activeOrgs.has(org.id)) continue;
                activeOrgs.add(org.id);
                const key = `work:${org.id}`;
                const geoMatches = !org.mapAddress || org.mapAddress === org.address.trim();
                const group = workGroups.get(key) ?? { id: key, kind: "work" as const, address: org.address.trim(), orgName: org.shortName || org.name, orgId: org.id, mapLng: geoMatches ? org.mapLng : undefined, mapLat: geoMatches ? org.mapLat : undefined, contacts: [] };
                if (!group.contacts.some((item) => item.docId === contact.docId)) group.contacts.push(contact);
                workGroups.set(key, group);
            }

            // 兼容没有组织经历、但联系人「单位」列能匹配组织档案的情况。
            if (activeOrgs.size === 0 && contact.org.trim()) {
                const org = orgList.find((item) => item.name === contact.org.trim());
                if (org?.address?.trim()) {
                    const key = `work:${org.id}`;
                    const geoMatches = !org.mapAddress || org.mapAddress === org.address.trim();
                const group = workGroups.get(key) ?? { id: key, kind: "work" as const, address: org.address.trim(), orgName: org.shortName || org.name, orgId: org.id, mapLng: geoMatches ? org.mapLng : undefined, mapLat: geoMatches ? org.mapLat : undefined, contacts: [] };
                    if (!group.contacts.some((item) => item.docId === contact.docId)) group.contacts.push(contact);
                    workGroups.set(key, group);
                }
            }
        }

        const result = [...homeGroups.values(), ...workGroups.values()];
        for (const group of result) group.contacts.sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));
        result.sort((a, b) => a.kind === b.kind ? (a.orgName || a.address).localeCompare(b.orgName || b.address, "zh-Hans-CN") : a.kind === "home" ? -1 : 1);
        return result;
    }

    $: groups = buildGroups(contacts, organizations, memberships);
    $: if (!mapDefaultRegion && scopeMode === "default") scopeMode = "all";
    $: scopeGroups = scopeMode === "default" && mapDefaultRegion
        ? groups.filter((group) => addressMatchesRegion(group.address, mapDefaultRegion))
        : groups;

    const resolveAttempted = new Set<string>();
    let resolving = 0;
    let resolveRunning = false;
    let resolveMessage = "";
    $: missingCount = filtered.filter((group) => typeof group.mapLng !== "number" || typeof group.mapLat !== "number").length;

    function withGeocodeTimeout(address: string): Promise<{ lng: number; lat: number } | null> {
        return Promise.race([
            geocodeForAmap(address),
            new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 7000)),
        ]);
    }

    async function resolveMissingCoordinates() {
        if (resolveRunning) return;
        resolveAttempted.clear();
        const missing = groups.filter((group) => {
            if (typeof group.mapLng === "number" && typeof group.mapLat === "number") return false;
            const key = `${group.kind}:${group.id}:${group.address}`;
            if (resolveAttempted.has(key)) return false;
            resolveAttempted.add(key);
            return true;
        });
        if (!missing.length) return;
        resolveRunning = true;
        resolving = missing.length;
        resolveMessage = `正在补全 ${resolving} 个地址的坐标…`;
        try {
            // 地址解析服务可能较慢，分批并发，避免一次请求拖住整个地图。
            for (let index = 0; index < missing.length; index += 3) {
                const batch = missing.slice(index, index + 3);
                await Promise.all(batch.map(async (group) => {
                    try {
                        const point = await withGeocodeTimeout(group.address);
                        if (!point) return;
                        if (group.kind === "home") {
                            await onResolveHomeGeo(group.contacts.map((contact) => contact.docId), point, group.address);
                        } else if (group.orgId) {
                            await onResolveWorkGeo(group.orgId, point, group.address);
                        }
                    } catch (error) {
                        console.warn("[mankeep] resolve map coordinate failed", error);
                    } finally {
                        resolving -= 1;
                        resolveMessage = resolving > 0 ? `正在补全 ${resolving} 个地址的坐标…` : "";
                    }
                }));
            }
        } finally {
            resolveRunning = false;
            resolving = 0;
            resolveMessage = "";
        }
    }


    $: filtered = scopeGroups.filter((group) => {
        if (filter !== "all" && group.kind !== filter) return false;
        const value = query.trim().toLowerCase();
        if (!value) return true;
        return group.address.toLowerCase().includes(value)
            || group.orgName.toLowerCase().includes(value)
            || group.contacts.some((contact) => contact.name.toLowerCase().includes(value));
    });
    $: homeCount = groups.filter((group) => group.kind === "home").length;
    $: workCount = groups.filter((group) => group.kind === "work").length;
    $: peopleCount = new Set(groups.flatMap((group) => group.contacts.map((contact) => contact.docId))).size;
    // 地图跟随当前筛选自动缩放；没有匹配坐标时地图仍保留（不会消失）。
    $: mapPins = filtered
        .filter((group): group is typeof group & { mapLng: number; mapLat: number } => typeof group.mapLng === "number" && typeof group.mapLat === "number" && Number.isFinite(group.mapLng) && Number.isFinite(group.mapLat))
        .map((group) => ({
            id: group.id,
            kind: group.kind,
            lng: group.mapLng,
            lat: group.mapLat,
            address: group.address,
            orgName: group.orgName,
            orgId: group.orgId,
            contacts: group.contacts,
        }));

    async function openMap(group: AddressGroup) {
        if (opening) return;
        opening = group.id;
        mapHint = "";
        // 公司地址在保存时已经生成坐标，直接打开标记点，不再重复搜索。
        if (typeof group.mapLng === "number" && typeof group.mapLat === "number") {
            window.open(mapMarkerUrl(mapProvider, { lng: group.mapLng, lat: group.mapLat }), "_blank", "noopener,noreferrer");
            opening = "";
            return;
        }
        const popup = window.open("about:blank", "_blank");
        try {
            const point = await geocodeForAmap(group.address);
            const url = point ? mapMarkerUrl(mapProvider, point) : mapSearchUrl(mapProvider, group.address);
            if (popup) popup.location.href = url;
            else window.open(url, "_blank", "noopener,noreferrer");
        } catch {
            mapHint = "地图打开失败，请检查网络后重试。";
            popup?.close();
        } finally {
            opening = "";
        }
    }

</script>

<div class="rm-page">
    <div class="rm-map-toolbar">
        <div class="rm-segmented" aria-label="地址类型">
            <button type="button" class:active={filter === "all"} on:click={() => (filter = "all")}>全部</button>
            <button type="button" class:active={filter === "home"} on:click={() => (filter = "home")}>家庭</button>
            <button type="button" class:active={filter === "work"} on:click={() => (filter = "work")}>公司</button>
        </div>
        <div class="rm-segmented" aria-label="地图范围">
            <button type="button" class:active={scopeMode === "all"} on:click={() => (scopeMode = "all")}>全部</button>
            <button type="button" class:active={scopeMode === "default"} disabled={!mapDefaultRegion} title={mapDefaultRegion || "未设置默认城区"} on:click={() => (scopeMode = "default")}>默认城区</button>
        </div>
        <span class="rm-hint">{mapDefaultRegion ? mapDefaultRegion : "未设置默认城区"}</span>
        <div class="rm-topbar-spacer"></div>
        <span class="rm-hint">{filtered.length} 个地址 · {peopleCount} 人 · 家庭 {homeCount} · 公司 {workCount}</span>
    </div>

    <p class="rm-org-desc">按地址合并展示：同一家公司、同一个家庭住址只出现一次。点击{mapProviderLabel(mapProvider)}可以立即定位；没有坐标时会先尝试解析地址。</p>
    {#if resolveMessage}<div class="rm-map-hint">{resolveMessage}</div>{/if}
    {#if mapHint}<div class="rm-map-hint">{mapHint}</div>{/if}

    {#if groups.length > 0}
        <section class="rm-global-map-section">
            <div class="rm-global-map-head">
                <h2>全局地图</h2>
                <span class="rm-hint">{mapPins.length ? `${mapPins.length} / ${filtered.length} 个地址有坐标 · 点击标记查看地址和联系人` : "当前筛选没有已保存坐标"}</span>
                <span class="rm-global-map-legend"><i class="home"></i>家庭 <i class="work"></i>公司</span>
                {#if missingCount > 0}
                    <button class="rm-btn rm-btn-sm" type="button" disabled={resolveRunning} on:click={resolveMissingCoordinates}>
                        {resolveRunning ? "补全中…" : `补全坐标（${missingCount}）`}
                    </button>
                {/if}
            </div>
            {#if !mapPins.length}
                <div class="rm-map-coord-hint">当前筛选有 {missingCount} 个地址尚未生成坐标；可点击上方「补全坐标」，或在联系人/组织中精准选点。</div>
            {/if}
            <GlobalMap pins={mapPins} onOpenContact={onOpenContact} onOpenOrg={onOpenOrg} />
        </section>
    {/if}

    {#if groups.length === 0}
        <div class="rm-empty">
            <div class="rm-empty-mark"><MapPin size={24} strokeWidth={1.7} /></div>
            <strong>还没有可用地址</strong>
            <p>在联系人详情填写家庭住址，或在组织里填写公司地址后，这里会按地址汇总显示。</p>
        </div>
    {:else if filtered.length === 0}
        <div class="rm-empty">
            <div class="rm-empty-mark"><Search size={24} strokeWidth={1.7} /></div>
            <strong>没有匹配的地址</strong>
            <p>换个关键词，或切换地址类型。</p>
            <button class="rm-btn" type="button" on:click={() => { filter = "all"; scopeMode = "all"; onClearFilters(); }} style="margin-top:10px">清空搜索与筛选</button>
        </div>
    {:else}
        <div class="rm-map-grid">
            {#each filtered as group (group.id)}
                <article class="rm-map-card">
                    <div class="rm-map-card-head">
                        <span class="rm-map-kind {group.kind}">
                            {#if group.kind === "home"}<Home size={13} strokeWidth={1.8} />家庭{:else}<Building2 size={13} strokeWidth={1.8} />公司{/if}
                        </span>
                        <span class="rm-hint">{group.contacts.length} 人</span>
                    </div>
                    {#if group.orgName}
                        {#if group.orgId}
                            <button class="rm-map-org rm-map-org-link" type="button" on:click={() => onOpenOrg(group.orgId!)}>{group.orgName}</button>
                        {:else}
                            <div class="rm-map-org">{group.orgName}</div>
                        {/if}
                    {/if}
                    <div class="rm-map-address"><MapPin size={14} strokeWidth={1.8} />{group.address}</div>
                    <div class="rm-map-people">
                        {#each group.contacts as contact (contact.docId)}
                            <button class="rm-map-person" type="button" on:click={() => onOpenContact(contact)}>{contact.name}</button>
                        {/each}
                    </div>
                    <div class="rm-map-actions">
                        <button class="rm-btn rm-btn-sm" type="button" disabled={Boolean(opening)} on:click={() => openMap(group)}>{opening === group.id ? "定位中…" : mapProviderLabel(mapProvider)}</button>
                    </div>
                </article>
            {/each}
        </div>
    {/if}
</div>

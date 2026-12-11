<script lang="ts">
    import type { Contact, OrgMembership, Organization } from "../../types";
    import { isActiveStatus, membershipDateText, orgKindLabel, orgStatusLabel } from "../../services/organizations";
    import { mapMarkerUrl, mapProviderLabel, mapSearchUrl } from "../../services/geocode";
    import type { MapProvider } from "../../services/data";
    import { MapPin } from "@lucide/svelte";

    export let organization: Organization;
    export let members: Array<{ membership: OrgMembership; contact: Contact }> = [];
    export let onClose: () => void = () => {};
    export let onEdit: (org: Organization) => void = () => {};
    export let onDelete: (org: Organization) => void = () => {};
    export let onEditMembership: (membership: OrgMembership) => void = () => {};
    export let onRemoveMember: (membership: OrgMembership) => void = () => {};
    export let onAddMembers: () => void = () => {};
    export let busy = false;
    export let mapProvider: MapProvider = "amap";

    $: currentCount = members.filter((row) => isActiveStatus(row.membership.status)).length;
    $: websiteHref = organization.website
        ? (/^https?:\/\//i.test(organization.website) ? organization.website : `https://${organization.website}`)
        : "";

    function onKeydown(event: KeyboardEvent) {
        if (event.key === "Escape") onClose();
    }

    $: geoMatches = !organization.mapAddress || organization.mapAddress === organization.address.trim();
    $: officeMapUrl = geoMatches && typeof organization.mapLng === "number" && typeof organization.mapLat === "number"
        ? mapMarkerUrl(mapProvider, { lng: organization.mapLng, lat: organization.mapLat })
        : mapSearchUrl(mapProvider, organization.address || "");
</script>

<svelte:window on:keydown={onKeydown} />

<div class="rm-backdrop" role="presentation" on:click|self={onClose}>
    <div class="rm-drawer" role="dialog" aria-modal="true" aria-label={`${organization.name} 组织`}>
        <header class="rm-drawer-head">
            {#if organization.logo}
                <img class="rm-org-logo lg" src={organization.logo} alt={`${organization.name} Logo`} />
            {:else}
                <div class="rm-org-mark">{organization.name.slice(0, 1)}</div>
            {/if}
            <div class="rm-drawer-title">
                <h2>{organization.name}</h2>
                <div class="rm-sub">
                    <span class="rm-chip primary">{orgKindLabel(organization.kind)}</span>
                    {#if organization.shortName}<span class="rm-chip" style="margin-left:6px">{organization.shortName}</span>{/if}
                    <span style="margin-left:6px">{members.length} 段经历 · {currentCount} 位当前</span>
                </div>
            </div>
            <button class="rm-icon-btn" type="button" aria-label="关闭" on:click={onClose}>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
            </button>
        </header>

        <div class="rm-drawer-body">
            {#if organization.website}
                <section class="rm-detail-section">
                    <h3>官网</h3>
                    <a class="rm-link" href={websiteHref} target="_blank" rel="noreferrer">{organization.website}</a>
                </section>
            {/if}

            {#if organization.kind === "company" && (organization.foundedAt || organization.legalRepresentative || organization.registeredCapital || organization.paidInCapital)}
                <section class="rm-detail-section">
                    <h3>工商信息</h3>
                    <dl class="rm-kv">
                        {#if organization.foundedAt}<dt>成立 / 注册时间</dt><dd>{organization.foundedAt}</dd>{/if}
                        {#if organization.registeredCapital}<dt>注册资本</dt><dd>{organization.registeredCapital} 万元</dd>{/if}
                        {#if organization.paidInCapital}<dt>实缴资本</dt><dd>{organization.paidInCapital} 万元</dd>{/if}
                        {#if organization.legalRepresentative}<dt>法人</dt><dd>{organization.legalRepresentative}</dd>{/if}
                    </dl>
                </section>
            {/if}

            {#if (organization.kind === "company" || organization.kind === "school") && organization.departments?.length}
                <section class="rm-detail-section">
                    <h3>{organization.kind === "school" ? "院系" : "部门"}</h3>
                    <div class="rm-chips">
                        {#each organization.departments as department (department)}
                            <span class="rm-chip">{department}</span>
                        {/each}
                    </div>
                </section>
            {/if}

            {#if organization.address}
                <section class="rm-detail-section">
                    <h3>{organization.kind === "company" ? "办公地址" : "地址"}</h3>
                    <a class="rm-detail-address" href={officeMapUrl} target="_blank" rel="noopener noreferrer" title={`在${mapProviderLabel(mapProvider)}中打开`}>
                        <MapPin size={15} strokeWidth={1.8} />
                        <span>{organization.address}</span>
                    </a>
                </section>
            {/if}

            {#if organization.note}
                <section class="rm-detail-section">
                    <h3>备注</h3>
                    <div class="rm-note-text">{organization.note}</div>
                </section>
            {/if}

            <section class="rm-detail-section">
                <div class="rm-section-head">
                    <h3 style="margin:0">成员与经历</h3>
                    <button class="rm-link" type="button" on:click={onAddMembers} disabled={busy}>+ 添加联系人</button>
                </div>

                {#if members.length}
                    <div class="rm-list">
                        {#each members as row (row.membership.id)}
                            <div class="rm-list-row" style="cursor:default;align-items:flex-start">
                                <div class="rm-list-main">
                                    <div class="rm-list-name">
                                        {row.contact.name}
                                        <span class="rm-chip {isActiveStatus(row.membership.status) ? 'ok' : 'muted'}">{orgStatusLabel(organization.kind, row.membership.status)}</span>
                                    </div>
                                    <div class="rm-list-sub">
                                        {[row.membership.role || "未填写院系 / 部门", row.membership.position, membershipDateText(row.membership)].filter(Boolean).join(" · ")}
                                    </div>
                                </div>
                                <div class="rm-row-actions" style="opacity:1">
                                    <button class="rm-btn rm-btn-sm" type="button" on:click={() => onEditMembership(row.membership)} disabled={busy}>编辑</button>
                                    <button class="rm-btn rm-btn-sm rm-btn-danger" type="button" on:click={() => onRemoveMember(row.membership)} disabled={busy}>移出</button>
                                </div>
                            </div>
                        {/each}
                    </div>
                {:else}
                    <div class="rm-empty" style="padding:26px">
                        <div class="rm-empty-mark">＋</div>
                        <strong>还没有成员</strong>
                        <p>从联系人里选人加入这个组织，再补上时间、角色和状态。</p>
                    </div>
                {/if}
            </section>
        </div>

        <footer class="rm-drawer-foot">
            <button class="rm-btn" type="button" on:click={() => onEdit(organization)}>编辑组织</button>
            <div style="flex:1"></div>
            <button class="rm-btn rm-btn-danger" type="button" on:click={() => onDelete(organization)}>删除组织</button>
        </footer>
    </div>
</div>

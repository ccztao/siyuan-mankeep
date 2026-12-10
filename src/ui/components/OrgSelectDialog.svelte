<script lang="ts">
    import type { Organization } from "../../types";
    import { orgKindLabel } from "../../services/organizations";
    import Modal from "./Modal.svelte";

    export let organizations: Organization[] = [];
    export let onSelect: (org: Organization) => void = () => {};
    export let onClose: () => void = () => {};

    let query = "";
    $: filtered = organizations
        .filter((org) => {
            const value = query.trim().toLowerCase();
            if (!value) return true;
            return org.name.toLowerCase().includes(value) || org.shortName.toLowerCase().includes(value) || orgKindLabel(org.kind).includes(value);
        })
        .sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));
</script>

<Modal title="添加组织经历" showFooter={false} onClose={onClose}>
    <div class="rm-hint" style="margin-bottom:10px">选择一个已建立的组织，然后补上角色、日期和状态。</div>
    <div class="rm-search" style="max-width:none;margin-bottom:10px">
        <span class="rm-search-icon">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>
        </span>
        <input class="rm-input" placeholder="搜索组织…" bind:value={query} />
    </div>

    {#if filtered.length}
        <div class="rm-org-select-list">
            {#each filtered as org (org.id)}
                <button class="rm-org-select-item" type="button" on:click={() => onSelect(org)}>
                    {#if org.logo}
                        <img class="rm-org-logo sm" src={org.logo} alt="" />
                    {:else}
                        <div class="rm-org-mark sm">{(org.shortName || org.name).slice(0, 1)}</div>
                    {/if}
                    <div class="rm-list-main">
                        <div class="rm-list-name">{org.name}</div>
                        <div class="rm-list-sub">{org.shortName ? `${org.shortName} · ` : ""}{orgKindLabel(org.kind)}</div>
                    </div>
                </button>
            {/each}
        </div>
    {:else}
        <div class="rm-empty" style="padding:30px">
            <div class="rm-empty-mark">▦</div>
            <strong>没有匹配的组织</strong>
            <p>先去「组织」页建立学校、单位或团体。</p>
        </div>
    {/if}

    <div style="display:flex;justify-content:flex-end;margin-top:16px">
        <button class="rm-btn" type="button" on:click={onClose}>取消</button>
    </div>
</Modal>

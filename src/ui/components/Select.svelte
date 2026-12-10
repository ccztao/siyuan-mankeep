<script lang="ts">
    import { onMount, onDestroy, tick } from "svelte";

    export let value = "";
    export let options: Array<{ value: string; label: string; disabled?: boolean; keywords?: string }> = [];
    export let disabled = false;
    export let id = "";
    export let ariaLabel = "";
    export let placeholder = "请选择";
    export let searchable = false;
    export let searchPlaceholder = "搜索…";
    export let className = "";
    export let onchange: (value: string) => void = () => {};

    let open = false;
    let root: HTMLElement | null = null;
    let alignRight = false;
    let alignUp = false;
    let search = "";
    let searchInput: HTMLInputElement | null = null;
    const uid = `rm-select-${Math.random().toString(36).slice(2)}`;

    $: visibleOptions = searchable && search.trim()
        ? options.filter((option) => `${option.label} ${option.keywords ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()))
        : options;

    function toggle() {
        if (!open) {
            search = "";
            if (searchable) void tick().then(() => searchInput?.focus());
            const trigger = root?.querySelector(".rm-custom-select-trigger") as HTMLElement | null;
            if (trigger) {
                const rect = trigger.getBoundingClientRect();
                // 菜单最小 180px；靠近视口右侧时向右对齐，避免被侧栏或窗口裁切。
                alignRight = rect.right + 360 > window.innerWidth;
                alignUp = rect.bottom + 300 > window.innerHeight;
            }
            window.dispatchEvent(new CustomEvent("rm-select-open", { detail: uid }));
        }
        open = !open;
    }

    function onOtherOpen(event: Event) {
        if ((event as CustomEvent).detail !== uid) open = false;
    }

    onMount(() => {
        window.addEventListener("rm-select-open", onOtherOpen);
        return () => window.removeEventListener("rm-select-open", onOtherOpen);
    });

    $: selected = options.find((option) => option.value === value);

    function choose(next: string) {
        if (disabled) return;
        open = false;
        onchange(next);
    }

    function onWindowClick(event: MouseEvent) {
        if (root && !root.contains(event.target as Node)) open = false;
    }

    function onWindowKeydown(event: KeyboardEvent) {
        if (event.key === "Escape") open = false;
    }
</script>

<svelte:window on:click={onWindowClick} on:keydown={onWindowKeydown} />

<div class="rm-custom-select {className}" class:open bind:this={root}>
    <button
        {id}
        type="button"
        class="rm-custom-select-trigger"
        class:open
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        {disabled}
        on:click|stopPropagation={toggle}
    >
        <span class="rm-custom-select-label">{selected?.label ?? placeholder}</span>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </button>
    {#if open}
        <div class="rm-custom-select-menu" class:align-right={alignRight} class:align-up={alignUp} role="listbox" on:click|stopPropagation>
            {#if searchable}
                <input class="rm-custom-select-search" bind:this={searchInput} bind:value={search} placeholder={searchPlaceholder} on:click|stopPropagation on:keydown|stopPropagation />
            {/if}
            {#if visibleOptions.length === 0}
                <div class="rm-custom-select-empty">没有匹配项</div>
            {:else}
            {#each visibleOptions as option (option.value)}
                <button
                    type="button"
                    class="rm-custom-select-option"
                    class:active={option.value === value}
                    role="option"
                    aria-selected={option.value === value}
                    disabled={option.disabled}
                    on:click={() => choose(option.value)}
                >
                    <span class="rm-custom-select-check">{#if option.value === value}✓{/if}</span>
                    <span>{option.label}</span>
                </button>
            {/each}
            {/if}
        </div>
    {/if}
</div>

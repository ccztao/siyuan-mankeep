<script lang="ts">
    import { onMount, onDestroy, tick } from "svelte";
    import { firstEnabledIndex, lastEnabledIndex, nextEnabledIndex } from "./selectNavigation";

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
    let triggerEl: HTMLButtonElement | null = null;
    let activeIndex = -1;
    const uid = `rm-select-${Math.random().toString(36).slice(2)}`;
    const menuId = `${uid}-menu`;

    function optionId(index: number): string {
        return `${uid}-option-${index}`;
    }

    function openMenu() {
        search = "";
        const selectedIndex = options.findIndex((option) => option.value === value && !option.disabled);
        activeIndex = selectedIndex >= 0 ? selectedIndex : firstEnabledIndex(options);
        const trigger = triggerEl ?? (root?.querySelector(".rm-custom-select-trigger") as HTMLElement | null);
        if (trigger) {
            const rect = trigger.getBoundingClientRect();
            alignRight = rect.right + 360 > window.innerWidth;
            alignUp = rect.bottom + 300 > window.innerHeight;
        }
        window.dispatchEvent(new CustomEvent("rm-select-open", { detail: uid }));
        open = true;
        if (searchable) void tick().then(() => searchInput?.focus());
    }

    function moveActive(step: 1 | -1) {
        activeIndex = nextEnabledIndex(visibleOptions, activeIndex, step);
    }

    function chooseActive() {
        const option = visibleOptions[activeIndex];
        if (option && !option.disabled) choose(option.value);
    }

    function onTriggerKeydown(event: KeyboardEvent) {
        if (disabled) return;
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) openMenu();
            else moveActive(event.key === "ArrowDown" ? 1 : -1);
        } else if (event.key === "Enter" || event.key === " ") {
            if (open) {
                event.preventDefault();
                chooseActive();
            }
        } else if (event.key === "Home" && open) {
            event.preventDefault();
            activeIndex = firstEnabledIndex(visibleOptions);
        } else if (event.key === "End" && open) {
            event.preventDefault();
            activeIndex = lastEnabledIndex(visibleOptions);
        }
    }

    function onMenuKeydown(event: KeyboardEvent) {
        if (event.key === "ArrowDown") {
            event.preventDefault();
            moveActive(1);
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            moveActive(-1);
        } else if (event.key === "Home") {
            event.preventDefault();
            activeIndex = firstEnabledIndex(visibleOptions);
        } else if (event.key === "End") {
            event.preventDefault();
            activeIndex = lastEnabledIndex(visibleOptions);
        } else if (event.key === "Enter") {
            event.preventDefault();
            chooseActive();
        } else if (event.key === "Escape") {
            event.preventDefault();
            open = false;
            triggerEl?.focus();
        } else if (event.key === "Tab") {
            open = false;
        }
    }

    $: visibleOptions = searchable && search.trim()
        ? options.filter((option) => `${option.label} ${option.keywords ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()))
        : options;

    function toggle() {
        if (open) open = false;
        else openMenu();
    }

    function onOtherOpen(event: Event) {
        if ((event as CustomEvent).detail !== uid) open = false;
    }

    onMount(() => {
        window.addEventListener("rm-select-open", onOtherOpen);
        return () => window.removeEventListener("rm-select-open", onOtherOpen);
    });

    $: selected = options.find((option) => option.value === value);
    $: if (open && (activeIndex < 0 || activeIndex >= visibleOptions.length || visibleOptions[activeIndex]?.disabled)) {
        activeIndex = firstEnabledIndex(visibleOptions);
    }

    function choose(next: string) {
        if (disabled) return;
        open = false;
        onchange(next);
        void tick().then(() => triggerEl?.focus());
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
        bind:this={triggerEl}
        aria-haspopup="listbox"
        aria-controls={menuId}
        aria-expanded={open}
        aria-label={ariaLabel}
        {disabled}
        on:click|stopPropagation={toggle}
        on:keydown={onTriggerKeydown}
    >
        <span class="rm-custom-select-label">{selected?.label ?? placeholder}</span>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </button>
    {#if open}
        <div class="rm-custom-select-menu" id={menuId} tabindex="-1" class:align-right={alignRight} class:align-up={alignUp} role="listbox" aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined} on:click|stopPropagation on:keydown|stopPropagation={onMenuKeydown}>
            {#if searchable}
                <input class="rm-custom-select-search" bind:this={searchInput} bind:value={search} placeholder={searchPlaceholder} on:click|stopPropagation on:input={() => (activeIndex = firstEnabledIndex(visibleOptions))} on:keydown|stopPropagation={onMenuKeydown} />
            {/if}
            {#if visibleOptions.length === 0}
                <div class="rm-custom-select-empty">没有匹配项</div>
            {:else}
            {#each visibleOptions as option, index (option.value)}
                <button
                    id={optionId(index)}
                    type="button"
                    tabindex="-1"
                    class="rm-custom-select-option"
                    class:active={option.value === value}
                    class:highlighted={index === activeIndex}
                    role="option"
                    aria-selected={option.value === value}
                    disabled={option.disabled}
                    on:mouseenter={() => (activeIndex = index)}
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

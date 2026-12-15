<script lang="ts">
    import { onMount, tick } from "svelte";

    export let title = "";
    export let wide = false;
    export let showFooter = true;
    export let onClose: () => void = () => {};

    let dialogEl: HTMLDivElement | null = null;
    let previousFocus: HTMLElement | null = null;
    const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

    function focusables(): HTMLElement[] {
        return dialogEl ? Array.from(dialogEl.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null) : [];
    }

    function onKeydown(event: KeyboardEvent) {
        if (event.key === "Escape") {
            event.preventDefault();
            onClose();
            return;
        }
        if (event.key !== "Tab") return;
        const items = focusables();
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (!active || !dialogEl?.contains(active)) {
            event.preventDefault();
            first.focus();
        } else if (event.shiftKey && active === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && active === last) {
            event.preventDefault();
            first.focus();
        }
    }

    onMount(() => {
        previousFocus = document.activeElement as HTMLElement | null;
        void tick().then(() => {
            const preferred = dialogEl?.querySelector<HTMLElement>('[autofocus], input:not([disabled]), textarea:not([disabled]), select:not([disabled])');
            (preferred ?? focusables()[0] ?? dialogEl)?.focus();
        });
        return () => previousFocus?.focus?.();
    });
</script>

<svelte:window on:keydown={onKeydown} />

<div class="rm-modal-backdrop" role="presentation" on:click|self={onClose}>
    <div class="rm-modal {wide ? 'wide' : ''}" bind:this={dialogEl} tabindex="-1" role="dialog" aria-modal="true" aria-label={title}>
        <header class="rm-modal-head">
            <h2>{title}</h2>
            <div class="rm-modal-head-actions">
                <slot name="headerActions" />
                <button class="rm-icon-btn" type="button" aria-label="关闭" on:click={onClose}>
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
                </button>
            </div>
        </header>
        <div class="rm-modal-body">
            <slot />
        </div>
        {#if showFooter}
            <footer class="rm-modal-foot">
                <slot name="footer" />
            </footer>
        {/if}
    </div>
</div>

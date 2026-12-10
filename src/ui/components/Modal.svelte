<script lang="ts">
    export let title = "";
    export let wide = false;
    export let showFooter = true;
    export let onClose: () => void = () => {};

    function onKeydown(event: KeyboardEvent) {
        if (event.key === "Escape") {
            event.preventDefault();
            onClose();
        }
    }
</script>

<svelte:window on:keydown={onKeydown} />

<div class="rm-modal-backdrop" role="presentation" on:click|self={onClose}>
    <div class="rm-modal {wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label={title}>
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

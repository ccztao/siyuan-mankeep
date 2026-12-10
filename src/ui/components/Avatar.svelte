<script lang="ts">
    import { colorForName, initials } from "../../domain/format";
    import { GROUP_COLORS } from "../../domain/fields";

    export let name = "";
    export let group = "";
    export let photo = "";
    export let size: "sm" | "md" | "lg" = "md";

    $: groupName = group.trim();
    $: color = groupName
        ? GROUP_COLORS[groupName] ?? colorForName(name)
        : "#95a1a8";
    $: text = initials(name);
</script>

{#if photo}
    <div class="rm-avatar rm-avatar-photo {size === 'sm' ? 'sm' : size === 'lg' ? 'lg' : ''}" title={name}><img src={photo} alt={name} /></div>
{:else}
    <div class="rm-avatar {size === 'sm' ? 'sm' : size === 'lg' ? 'lg' : ''}" style="--avatar-color:{color}" title={name}>{text}</div>
{/if}

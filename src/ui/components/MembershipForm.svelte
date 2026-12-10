<script lang="ts">
    import type { Contact, OrgMembershipStatus, OrgMembership, Organization } from "../../types";
    import { orgStatusOptions } from "../../services/organizations";
    import { parseDateString, todayString } from "../../domain/format";
    import Select from "./Select.svelte";

    export let organization: Organization;
    export let contact: Contact;
    export let membership: OrgMembership | null = null;
    export let busy = false;
    export let error = "";
    export let onSave: (patch: { role: string; position: string; startDate: string; endDate: string; status: OrgMembershipStatus }) => void = () => {};
    export let onCancel: () => void = () => {};

    let role = membership?.role ?? "";
    let position = membership?.position ?? "";
    let startDate = membership?.startDate ?? "";
    let endDate = membership?.endDate ?? "";
    const initialStatuses = orgStatusOptions(organization.kind);
    let status: OrgMembershipStatus = initialStatuses.some((option) => option.value === (membership?.status ?? "current"))
        ? membership?.status ?? "current"
        : "current";
    let localError = "";
    $: statuses = orgStatusOptions(organization.kind);
    $: departments = organization.departments ?? [];
    $: isCompany = organization.kind === "company";
    $: isSchool = organization.kind === "school";
    $: canChooseDepartment = (isCompany || isSchool) && departments.length > 0;
    $: roleChoices = [
        { value: "", label: `未选择${isSchool ? "院系" : "部门"}` },
        ...departments.map((department) => ({ value: department, label: department })),
        ...(role && !departments.includes(role) ? [{ value: role, label: `${role}（已保存）` }] : []),
    ];
    $: statusChoices = statuses.map((option) => ({ value: option.value, label: option.label }));

    function submit() {
        localError = "";
        if (startDate && !parseDateString(startDate)) {
            localError = "开始日期格式不正确";
            return;
        }
        if (endDate && !parseDateString(endDate)) {
            localError = "结束日期格式不正确";
            return;
        }
        if (startDate && endDate && startDate > endDate) {
            localError = "开始日期不能晚于结束日期";
            return;
        }
        onSave({ role: role.trim(), position: position.trim(), startDate, endDate, status });
    }
</script>

<form on:submit|preventDefault={submit}>
    {#if localError}<div class="rm-error">{localError}</div>{/if}
    {#if error}<div class="rm-error">{error}</div>{/if}

    <div class="rm-hint" style="margin-bottom:12px">{contact.name} · {organization.name}</div>

    <div class="rm-form-grid">
        <div class="rm-field">
            <label class="rm-label" for="rm-membership-role">{isSchool ? "院系" : isCompany ? "部门" : "院系 / 部门"}</label>
            {#if canChooseDepartment}
                <Select id="rm-membership-role" value={role} options={roleChoices} ariaLabel="院系 / 部门" onchange={(next) => (role = next)} />
            {:else}
                <input id="rm-membership-role" class="rm-input" bind:value={role} placeholder={organization.kind === "school" ? "例如：基础医学院 / 教务处" : "例如：产品部 / 研发中心"} />
            {/if}
        </div>
        <div class="rm-field">
            <label class="rm-label" for="rm-membership-position">职位 / 学历</label>
            <input id="rm-membership-position" class="rm-input" bind:value={position} placeholder={organization.kind === "school" ? "例如：教授 / 本科 / 硕士" : "例如：产品经理 / 总监"} />
        </div>
        <div class="rm-field">
            <label class="rm-label" for="rm-membership-start">开始日期</label>
            <input id="rm-membership-start" class="rm-input" type="date" bind:value={startDate} />
        </div>
        <div class="rm-field">
            <label class="rm-label" for="rm-membership-end">结束日期</label>
            <input id="rm-membership-end" class="rm-input" type="date" bind:value={endDate} />
            <span class="rm-hint">结束日期至今可留空</span>
        </div>
        <div class="rm-field full">
            <label class="rm-label" for="rm-membership-status">状态</label>
            <Select id="rm-membership-status" value={status} options={statusChoices} ariaLabel="状态" onchange={(next) => (status = next as OrgMembershipStatus)} />
        </div>
    </div>

    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:18px">
        <button class="rm-btn" type="button" on:click={onCancel} disabled={busy}>取消</button>
        <button class="rm-btn rm-btn-primary" type="submit" disabled={busy}>{busy ? "保存中…" : "保存经历"}</button>
    </div>
</form>

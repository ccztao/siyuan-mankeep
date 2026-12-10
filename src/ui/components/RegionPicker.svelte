<script lang="ts">
    import { childOptions, formatRegion, parseRegion, provinceOptions } from "../../services/regions";
    import Select from "./Select.svelte";

    export let value = "";
    export let onchange: (value: string) => void = () => {};
    export let idPrefix = "rm-region";

    $: selection = parseRegion(value);
    $: provinces = provinceOptions();
    $: cities = childOptions(selection.provinceCode);
    $: districts = childOptions(selection.cityCode);
    $: provinceChoices = [{ value: "", label: "省 / 直辖市" }, ...provinces.map((item) => ({ value: item.code, label: item.name }))];
    $: cityChoices = [{ value: "", label: "城市" }, ...cities.map((item) => ({ value: item.code, label: item.name }))];
    $: districtChoices = [{ value: "", label: "区 / 县" }, ...districts.map((item) => ({ value: item.code, label: item.name }))];

    function emit(provinceCode: string, cityCode: string, districtCode: string) {
        onchange(formatRegion(provinceCode, cityCode, districtCode));
    }
</script>

<div class="rm-region-selects">
    <Select id={`${idPrefix}-province`} value={selection.provinceCode} options={provinceChoices} ariaLabel="省 / 直辖市" onchange={(next) => emit(next, "", "")} />
    <Select id={`${idPrefix}-city`} value={selection.cityCode} options={cityChoices} disabled={!selection.provinceCode} ariaLabel="城市" onchange={(next) => emit(selection.provinceCode, next, "")} />
    <Select id={`${idPrefix}-district`} value={selection.districtCode} options={districtChoices} disabled={!selection.cityCode} ariaLabel="区 / 县" onchange={(next) => emit(selection.provinceCode, selection.cityCode, next)} />
</div>

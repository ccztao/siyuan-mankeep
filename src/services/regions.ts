import rawAreaData from "china-area-data/data.json";

const AREA = rawAreaData as Record<string, Record<string, string>>;

export interface RegionSelection {
    provinceCode: string;
    cityCode: string;
    districtCode: string;
    province: string;
    city: string;
    district: string;
}

const EMPTY: RegionSelection = {
    provinceCode: "", cityCode: "", districtCode: "",
    province: "", city: "", district: "",
};

export function provinceOptions(): Array<{ code: string; name: string }> {
    return Object.entries(AREA["86"] ?? {}).map(([code, name]) => ({ code, name }));
}

export function childOptions(code: string): Array<{ code: string; name: string }> {
    if (!code) return [];
    return Object.entries(AREA[code] ?? {}).map(([childCode, name]) => ({ code: childCode, name }));
}

function shortName(name: string): string {
    return name
        .replace(/(壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区|省|市|地区|盟)$/u, "")
        .trim();
}

function containsName(value: string, name: string): boolean {
    if (!value || !name) return false;
    if (value.includes(name)) return true;
    const short = shortName(name);
    return short.length >= 2 && value.includes(short);
}

function findCode(options: Array<{ code: string; name: string }>, value: string): string {
    return options.find((option) => containsName(value, option.name))?.code ?? "";
}

export function parseRegion(value: string): RegionSelection {
    const text = value.trim();
    if (!text) return EMPTY;
    const provinces = provinceOptions();
    let provinceCode = findCode(provinces, text);
    // “浙江杭州”这类省略“省”的旧数据：按城市反查省份。
    if (!provinceCode) {
        outer: for (const province of provinces) {
            for (const city of childOptions(province.code)) {
                if (containsName(text, city.name)) {
                    provinceCode = province.code;
                    break outer;
                }
            }
        }
    }
    if (!provinceCode) return { ...EMPTY, province: text };
    const cities = childOptions(provinceCode);
    let cityCode = findCode(cities, text);
    // 直辖市通常只有“市辖区”，地址里不会写这个词，自动选中。
    if (!cityCode && cities.length === 1) cityCode = cities[0].code;
    const districts = cityCode ? childOptions(cityCode) : [];
    let districtCode = findCode(districts, text);
    if (!districtCode && cityCode && districts.length === 1) districtCode = districts[0].code;
    return {
        provinceCode,
        cityCode,
        districtCode,
        province: AREA["86"]?.[provinceCode] ?? "",
        city: AREA[provinceCode]?.[cityCode] ?? "",
        district: AREA[cityCode]?.[districtCode] ?? "",
    };
}

export function formatRegion(provinceCode: string, cityCode: string, districtCode: string): string {
    const province = AREA["86"]?.[provinceCode] ?? "";
    const city = AREA[provinceCode]?.[cityCode] ?? "";
    const district = AREA[cityCode]?.[districtCode] ?? "";
    return [province, city, district].filter(Boolean).join(" ");
}

export function formatRegionSelection(selection: RegionSelection): string {
    return formatRegion(selection.provinceCode, selection.cityCode, selection.districtCode);
}

/** 用于地址筛选：省/市/区三级名称，地址里匹配到每一级非空名称即命中。 */
export function regionFilterNames(value: string): string[] {
    const selection = parseRegion(value);
    return [selection.province, selection.city, selection.district].filter((name) => name && !name.includes("市辖区"));
}

export function addressMatchesRegion(address: string, value: string): boolean {
    const selection = parseRegion(value);
    // 地址通常不会重复写“省”，按用户选到的最深一级匹配即可。
    if (selection.district) return containsName(address, selection.district);
    if (selection.city && selection.city !== "市辖区") return containsName(address, selection.city);
    if (!selection.provinceCode) return true;
    if (containsName(address, selection.province)) return true;
    // 很多地址只写“杭州市”而不写“浙江省”；只选省时按省内城市匹配。
    return childOptions(selection.provinceCode).some((city) => containsName(address, city.name));
}

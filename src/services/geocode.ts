/** 点击地图时按地址做一次地理编码（OpenStreetMap Nominatim），再转换为高德/百度坐标。 */
export interface GeoPoint {
    lat: number;
    lng: number;
}

const cache = new Map<string, GeoPoint | null>();
let amapKey = "";

export function configureMapKey(key: string): void {
    amapKey = key.trim();
}

export function hasAmapKey(): boolean {
    return Boolean(amapKey);
}

const PI = Math.PI;
const A = 6378245.0;
const EE = 0.00669342162296594323;

function transformLat(x: number, y: number): number {
    let ret = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
    ret += (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3;
    ret += (20 * Math.sin(y * PI) + 40 * Math.sin(y / 3 * PI)) * 2 / 3;
    ret += (160 * Math.sin(y / 12 * PI) + 320 * Math.sin(y * PI / 30)) * 2 / 3;
    return ret;
}

function transformLng(x: number, y: number): number {
    let ret = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
    ret += (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3;
    ret += (20 * Math.sin(x * PI) + 40 * Math.sin(x / 3 * PI)) * 2 / 3;
    ret += (150 * Math.sin(x / 12 * PI) + 300 * Math.sin(x / 30 * PI)) * 2 / 3;
    return ret;
}

function wgs84ToGcj02(point: GeoPoint): GeoPoint {
    const dLat = transformLat(point.lng - 105, point.lat - 35);
    const dLng = transformLng(point.lng - 105, point.lat - 35);
    const radLat = point.lat / 180 * PI;
    let magic = Math.sin(radLat);
    magic = 1 - EE * magic * magic;
    const sqrtMagic = Math.sqrt(magic);
    return {
        lat: point.lat + (dLat * 180) / ((A * (1 - EE)) / (magic * sqrtMagic) * PI),
        lng: point.lng + (dLng * 180) / (A / sqrtMagic * Math.cos(radLat) * PI),
    };
}


function addressCandidates(address: string): string[] {
    const result: string[] = [];
    const add = (value: string) => {
        const text = value.trim().replace(/\s+/g, " ");
        if (text && !result.includes(text)) result.push(text);
    };
    add(address);
    const withoutBuilding = address
        .replace(/[（(][^）)]*[）)]/g, "")
        .replace(/(?:\d+|[一二三四五六七八九十百]+)\s*(?:号楼|号院|号|栋|幢|单元|室|层|楼).*$/, "")
        .replace(/[\s,，]+$/, "");
    add(withoutBuilding);
    const city = address.match(/(.{2,}?(?:市|自治州|地区))/)?.[1] ?? "";
    const district = address.match(/(?:市)([\u4e00-\u9fa5]{1,6}?(?:区|县|旗))/)?.[1] ?? "";
    const suffix = address.match(/(?:区|县|旗)([^区县旗市]{2,})$/)?.[1]?.trim()
        ?? address.match(/(?:市)([^区县旗市]{2,})$/)?.[1]?.trim();
    if (suffix) add(suffix);
    const road = address.match(/(?:区|县|旗|市)([\u4e00-\u9fa5]{2,10}?(?:路|街|道|大道|巷|弄|胡同))/)?.[1]
        ?? address.match(/([\u4e00-\u9fa5]{2,10}?(?:路|街|道|大道|巷|弄|胡同))/)?.[1]
        ?? "";
    if (road) {
        add(`${city}${district}${road}`);
        add(`${city}${road}`);
    } else if (district) {
        add(`${city}${district}`);
    }
    if (city) add(city);
    return result.slice(0, 5);
}

async function requestGeocode(query: string): Promise<GeoPoint | null> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    try {
        const response = await fetch(
            `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`,
            { headers: { Accept: "application/json" }, signal: controller.signal },
        );
        if (!response.ok) return null;
        const data = await response.json() as Array<{ lat?: string; lon?: string }>;
        const first = Array.isArray(data) ? data[0] : undefined;
        const lat = Number(first?.lat);
        const lng = Number(first?.lon);
        return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
    } catch {
        return null;
    } finally {
        window.clearTimeout(timer);
    }
}

async function requestPhoton(query: string): Promise<GeoPoint | null> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    try {
        const response = await fetch(
            `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=1`,
            { signal: controller.signal },
        );
        if (!response.ok) return null;
        const data = await response.json() as { features?: Array<{ geometry?: { coordinates?: number[] } }> };
        const coordinates = data.features?.[0]?.geometry?.coordinates;
        if (!coordinates || coordinates.length < 2) return null;
        const lng = Number(coordinates[0]);
        const lat = Number(coordinates[1]);
        return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
    } catch {
        return null;
    } finally {
        window.clearTimeout(timer);
    }
}

export async function geocodeAddress(address: string): Promise<GeoPoint | null> {
    const key = address.trim();
    if (!key) return null;
    if (cache.has(key)) return cache.get(key) ?? null;
    for (const candidate of addressCandidates(key)) {
        const point = await requestPhoton(candidate) ?? await requestGeocode(candidate);
        if (point) {
            cache.set(key, point);
            return point;
        }
    }
    cache.set(key, null);
    return null;
}


async function requestAmapGeocode(address: string): Promise<GeoPoint | null> {
    if (!amapKey) return null;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    try {
        const response = await fetch(
            `https://restapi.amap.com/v3/geocode/geo?address=${encodeURIComponent(address)}&key=${encodeURIComponent(amapKey)}`,
            { signal: controller.signal },
        );
        if (!response.ok) return null;
        const data = await response.json() as { status?: string; geocodes?: Array<{ location?: string }> };
        if (data.status !== "1") return null;
        const value = data.geocodes?.[0]?.location;
        if (!value) return null;
        const [lng, lat] = value.split(",").map(Number);
        return Number.isFinite(lng) && Number.isFinite(lat) ? { lng, lat } : null;
    } catch {
        return null;
    } finally {
        window.clearTimeout(timer);
    }
}

export async function geocodeForAmap(address: string): Promise<GeoPoint | null> {
    const exact = await requestAmapGeocode(address);
    if (exact) return exact;
    const wgs = await geocodeAddress(address);
    return wgs ? wgs84ToGcj02(wgs) : null;
}

/** 外部地图只接收坐标，不接收联系人/组织名称，避免把姓名带给第三方。 */
export function amapMarkerUrl(point: GeoPoint): string {
    return `https://uri.amap.com/marker?position=${point.lng},${point.lat}&name=${encodeURIComponent("地址")}&src=mankeep&coordinate=gaode&callnative=1`;
}

export function amapSearchUrl(address: string): string {
    return `https://uri.amap.com/search?keyword=${encodeURIComponent(address)}&src=mankeep&callnative=0`;
}
function gcj02ToWgs84(point: GeoPoint): GeoPoint {
    const dLat = transformLat(point.lng - 105, point.lat - 35);
    const dLng = transformLng(point.lng - 105, point.lat - 35);
    const radLat = point.lat / 180 * PI;
    let magic = Math.sin(radLat);
    magic = 1 - EE * magic * magic;
    const sqrtMagic = Math.sqrt(magic);
    const deltaLat = (dLat * 180) / ((A * (1 - EE)) / (magic * sqrtMagic) * PI);
    const deltaLng = (dLng * 180) / (A / sqrtMagic * Math.cos(radLat) * PI);
    return { lat: point.lat - deltaLat, lng: point.lng - deltaLng };
}

function gcj02ToBd09(point: GeoPoint): GeoPoint {
    const z = Math.sqrt(point.lng * point.lng + point.lat * point.lat) + 0.00002 * Math.sin(point.lat * PI * 3000 / 180);
    const theta = Math.atan2(point.lat, point.lng) + 0.000003 * Math.cos(point.lng * PI * 3000 / 180);
    return { lng: z * Math.cos(theta) + 0.0065, lat: z * Math.sin(theta) + 0.006 };
}

export type MapProvider = "amap" | "baidu" | "google";

export function mapMarkerUrl(provider: MapProvider, point: GeoPoint): string {
    if (provider === "baidu") {
        const bd = gcj02ToBd09(point);
        return `https://api.map.baidu.com/marker?location=${bd.lat},${bd.lng}&title=${encodeURIComponent("地址")}&output=html&src=webapp.mankeep`;
    }
    if (provider === "google") {
        // Google Maps 使用 WGS-84；只传坐标，不传姓名。
        const wgs = gcj02ToWgs84(point);
        return `https://www.google.com/maps/search/?api=1&query=${wgs.lat},${wgs.lng}`;
    }
    return amapMarkerUrl(point);
}

export function mapSearchUrl(provider: MapProvider, address: string): string {
    if (provider === "baidu") return `https://map.baidu.com/search/${encodeURIComponent(address)}`;
    if (provider === "google") return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
    return amapSearchUrl(address);
}

export function mapProviderLabel(provider: MapProvider): string {
    if (provider === "baidu") return "百度地图";
    if (provider === "google") return "Google 地图";
    return "高德地图";
}

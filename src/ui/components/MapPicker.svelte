<script lang="ts">
    import { onDestroy, onMount } from "svelte";
    import L from "leaflet";
    import "leaflet/dist/leaflet.css";
    import Modal from "./Modal.svelte";
    import { geocodeForAmap, hasAmapKey, type GeoPoint } from "../../services/geocode";

    export let address = "";
    export let initialLng: number | undefined = undefined;
    export let initialLat: number | undefined = undefined;
    export let onPick: (point: GeoPoint) => void = () => {};
    export let onClose: () => void = () => {};

    let mapElement: HTMLDivElement | null = null;
    let map: L.Map | null = null;
    let marker: L.CircleMarker | null = null;
    let picked: GeoPoint | null = null;
    let status = "在地图上点击准确位置，坐标精确到 6 位小数。";
    let searchQuery = address;

    const CITY_CENTERS: Array<[RegExp, [number, number]]> = [
        [/北京/, [39.9042, 116.4074]],
        [/上海/, [31.2304, 121.4737]],
        [/广州/, [23.1291, 113.2644]],
        [/深圳/, [22.5431, 114.0579]],
        [/杭州/, [30.2741, 120.1551]],
        [/南京/, [32.0603, 118.7969]],
        [/苏州/, [31.2989, 120.5853]],
        [/成都/, [30.5728, 104.0668]],
        [/重庆/, [29.5630, 106.5516]],
        [/武汉/, [30.5928, 114.3055]],
        [/西安/, [34.3416, 108.9398]],
        [/天津/, [39.3434, 117.3616]],
        [/长沙/, [28.2282, 112.9388]],
        [/郑州/, [34.7466, 113.6254]],
        [/青岛/, [36.0671, 120.3826]],
        [/宁波/, [29.8683, 121.5440]],
        [/厦门/, [24.4798, 118.0894]],
        [/福州/, [26.0745, 119.2965]],
        [/济南/, [36.6512, 117.1201]],
        [/合肥/, [31.8206, 117.2272]],
        [/昆明/, [25.0389, 102.7183]],
        [/沈阳/, [41.8057, 123.4315]],
        [/大连/, [38.9140, 121.6147]],
        [/哈尔滨/, [45.8038, 126.5350]],
        [/长春/, [43.8171, 125.3235]],
        [/石家庄/, [38.0428, 114.5149]],
        [/太原/, [37.8706, 112.5489]],
        [/南昌/, [28.6820, 115.8579]],
        [/南宁/, [22.8170, 108.3665]],
        [/贵阳/, [26.6470, 106.6302]],
        [/海口/, [20.0440, 110.1999]],
        [/兰州/, [36.0611, 103.8343]],
        [/乌鲁木齐/, [43.8256, 87.6168]],
        [/拉萨/, [29.6520, 91.1721]],
        [/银川/, [38.4872, 106.2309]],
        [/西宁/, [36.6171, 101.7782]],
        [/呼和浩特/, [40.8426, 111.7492]],
    ];

    const hasInitial = (): boolean => typeof initialLng === "number" && typeof initialLat === "number" && Number.isFinite(initialLng) && Number.isFinite(initialLat);

    function cityCenter(text = address): [number, number] | null {
        for (const [pattern, center] of CITY_CENTERS) {
            if (pattern.test(text)) return center;
        }
        return null;
    }

    function setPoint(point: GeoPoint, center = false) {
        picked = point;
        if (!map) return;
        if (!marker) {
            marker = L.circleMarker([point.lat, point.lng], { radius: 8, color: "#ffffff", weight: 2, fillColor: "#f0641a", fillOpacity: 1 }).addTo(map);
        } else {
            marker.setLatLng([point.lat, point.lng]);
        }
        if (center) map.setView([point.lat, point.lng], 16);
        status = `已选：${point.lng.toFixed(6)}, ${point.lat.toFixed(6)}`;
    }

    onMount(() => {
        if (!mapElement) return;
        const approximate = cityCenter();
        const start: [number, number] = hasInitial() ? [initialLat as number, initialLng as number] : approximate ?? [35.0, 105.0];
        map = L.map(mapElement, { zoomControl: true, attributionControl: true }).setView(start, hasInitial() ? 16 : approximate ? 13 : 4);
        L.tileLayer("https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}", {
            subdomains: "1234",
            maxZoom: 18,
            attribution: "© 高德地图",
        }).addTo(map);
        if (hasInitial()) setPoint({ lng: initialLng as number, lat: initialLat as number });
        map.on("click", (event: L.LeafletMouseEvent) => {
            setPoint({ lng: event.latlng.lng, lat: event.latlng.lat });
        });
        if (!hasInitial() && address.trim()) void searchAddress();
    });

    onDestroy(() => {
        map?.remove();
        map = null;
    });

    async function searchAddress() {
        const query = searchQuery.trim();
        if (!query) {
            status = "请输入道路、地标或地址";
            return;
        }
        status = "正在查找地址…";
        const point = await geocodeForAmap(query);
        if (point) {
            setPoint(point, true);
            return;
        }
        const approximate = cityCenter(query) ?? cityCenter();
        if (approximate) {
            map?.setView(approximate, 13);
            status = "没有解析到精确门牌，已定位到城市范围；请放大地图后点击准确位置";
            return;
        }
        status = "地址没有解析到，请先拖动/缩放地图到大致区域，再点击准确位置";
    }

    function confirm() {
        if (!picked) {
            status = "请先在地图上点击准确位置";
            return;
        }
        onPick(picked);
    }
</script>

<Modal title="精准选点" wide showFooter={false} {onClose}>
    <div class="rm-picker-toolbar">
        <input class="rm-input" bind:value={searchQuery} placeholder="输入道路、地标、小区或地址，先缩小范围" on:keydown={(event) => event.key === "Enter" && searchAddress()} />
        <button class="rm-btn rm-btn-sm" type="button" on:click={searchAddress}>搜索</button>
        <span class="rm-hint">{status}</span>
    </div>
    {#if !hasAmapKey()}
        <div class="rm-picker-key-note">未配置高德 Web 服务 Key：当前使用 OpenStreetMap / Photon 近似搜索。配置 Key 后可精确搜索高德 POI。</div>
    {/if}
    <div class="rm-picker-map" bind:this={mapElement}></div>
    <div class="rm-picker-foot">
        <button class="rm-btn" type="button" on:click={onClose}>取消</button>
        <button class="rm-btn rm-btn-primary" type="button" on:click={confirm} disabled={!picked}>使用此坐标</button>
    </div>
</Modal>

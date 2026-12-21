<script lang="ts">
    import { onDestroy, onMount } from "svelte";
    import L from "leaflet";
    import "leaflet/dist/leaflet.css";
    import type { Contact } from "../../types";

    interface MapPin {
        id: string;
        kind: "home" | "work";
        lng: number;
        lat: number;
        address: string;
        orgName: string;
        orgId?: string;
        contacts: Contact[];
    }

    export let pins: MapPin[] = [];
    export let onOpenContact: (contact: Contact) => void = () => {};
    export let onOpenOrg: (orgId: string) => void = () => {};

    let mapElement: HTMLDivElement | null = null;
    let map: L.Map | null = null;
    let layer: L.LayerGroup | null = null;
    let lastSignature = "";
    let lastDataSignature = "";
    const CLUSTER_RADIUS = 46;

    function pinIcon(kind: "home" | "work"): L.DivIcon {
        const color = kind === "work" ? "#0a66c2" : "#d64545";
        return L.divIcon({
            className: "rm-map-pin-icon",
            iconSize: [24, 32],
            iconAnchor: [12, 31],
            popupAnchor: [0, -28],
            html: `<svg viewBox="0 0 30 40" width="24" height="32" aria-hidden="true">
                <path d="M15 1C7.3 1 1 7.3 1 15c0 10.4 14 24 14 24s14-13.6 14-24C29 7.3 22.7 1 15 1Z" fill="${color}" stroke="#fff" stroke-width="2"/>
                <circle cx="15" cy="15" r="6.5" fill="#fff"/>
            </svg>`,
        });
    }

    function pinLabel(pin: MapPin): string {
        return `${pin.kind === "home" ? "家庭地址" : "公司地址"} · ${pin.address}`;
    }

    function clusterPins(): MapPin[][] {
        if (!map || map.getZoom() >= 16) return pins.map((pin) => [pin]);
        const used = new Set<number>();
        const points = pins.map((pin) => map!.project([pin.lat, pin.lng], map!.getZoom()));
        const groups: MapPin[][] = [];
        for (let i = 0; i < pins.length; i += 1) {
            if (used.has(i)) continue;
            used.add(i);
            const group = [pins[i]];
            for (let j = i + 1; j < pins.length; j += 1) {
                if (used.has(j) || points[i].distanceTo(points[j]) > CLUSTER_RADIUS) continue;
                used.add(j);
                group.push(pins[j]);
            }
            groups.push(group);
        }
        return groups;
    }

    function addPinMarker(pin: MapPin) {
        if (!layer) return;
        const marker = L.marker([pin.lat, pin.lng], {
            icon: pinIcon(pin.kind),
            title: pinLabel(pin),
        }).addTo(layer);
        const popup = document.createElement("div");
        popup.className = "rm-global-popup";
        const label = document.createElement("div");
        label.className = "rm-global-popup-label";
        label.textContent = pin.kind === "home" ? "家庭地址" : "公司地址";
        const org = document.createElement(pin.orgId ? "button" : "div");
        org.className = "rm-global-popup-org";
        if (pin.orgId) {
            (org as HTMLButtonElement).type = "button";
            org.classList.add("rm-global-popup-org-link");
            org.addEventListener("click", () => onOpenOrg(pin.orgId as string));
        }
        org.textContent = pin.orgName;
        const address = document.createElement("div");
        address.className = "rm-global-popup-address";
        address.textContent = pin.address;
        const people = document.createElement("div");
        people.className = "rm-global-popup-people";
        for (const contact of pin.contacts) {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = contact.name;
            button.addEventListener("click", () => onOpenContact(contact));
            people.appendChild(button);
        }
        popup.append(label);
        if (pin.orgName) popup.append(org);
        popup.append(address, people);
        marker.bindPopup(popup);
    }

    function renderPins() {
        if (!map || !layer) return;
        const dataSignature = JSON.stringify(pins.map((pin) => [pin.id, pin.lng, pin.lat, pin.address, pin.orgName, pin.contacts.map((contact) => contact.name)]));
        const signature = `${dataSignature}|${map.getZoom()}`;
        if (signature === lastSignature) return;
        lastSignature = signature;
        layer.clearLayers();
        for (const group of clusterPins()) {
            if (group.length === 1) {
                addPinMarker(group[0]);
                continue;
            }
            const lat = group.reduce((sum, pin) => sum + pin.lat, 0) / group.length;
            const lng = group.reduce((sum, pin) => sum + pin.lng, 0) / group.length;
            const labels = group.map(pinLabel).join("；");
            const icon = L.divIcon({
                className: "rm-map-cluster-icon",
                iconSize: [34, 34],
                iconAnchor: [17, 17],
                html: `<div class="rm-map-cluster-bubble" aria-label="${labels.replace(/"/g, "&quot;")} 共 ${group.length} 个">${group.length}</div>`,
            });
            L.marker([lat, lng], { icon, title: `${group.length} 个地址 · 点击放大`, zIndexOffset: 500 })
                .on("click", () => {
                    const bounds = L.latLngBounds(group.map((pin) => [pin.lat, pin.lng] as [number, number]));
                    map?.fitBounds(bounds, { padding: [48, 48], maxZoom: 16 });
                })
                .addTo(layer);
        }
        if (dataSignature !== lastDataSignature) {
            lastDataSignature = dataSignature;
            if (pins.length) {
                const bounds = L.latLngBounds(pins.map((pin) => [pin.lat, pin.lng] as [number, number]));
                map.fitBounds(bounds, { padding: [28, 28], maxZoom: 15 });
            }
        }
    }

    onMount(() => {
        if (!mapElement) return;
        map = L.map(mapElement, { zoomControl: true, attributionControl: true }).setView([35.0, 105.0], 4);
        L.tileLayer("https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}", {
            subdomains: "1234",
            maxZoom: 18,
            attribution: "© 高德地图",
        }).addTo(map);
        layer = L.layerGroup().addTo(map);
        map.on("zoomend", renderPins);
        renderPins();
    });

    $: if (map && pins) renderPins();

    onDestroy(() => {
        map?.remove();
        map = null;
    });
</script>

<div class="rm-global-map" bind:this={mapElement}></div>

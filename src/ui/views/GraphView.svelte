<script lang="ts">
    import type { Contact, OrgMembership, Organization } from "../../types";
    import { isActiveStatus, orgKindLabel } from "../../services/organizations";
    import { Download, Eye, EyeOff, Maximize2, RefreshCw, ZoomIn, ZoomOut } from "@lucide/svelte";
    import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from "d3-force";
    import Select from "../components/Select.svelte";

    export let contacts: Contact[] = [];
    export let organizations: Organization[] = [];
    export let memberships: OrgMembership[] = [];
    export let selfDocId = "";
    export let searchQuery = "";
    export let onOpenPerson: (contact: Contact) => void = () => {};
    export let onOpenOrg: (org: Organization) => void = () => {};

    const W = 920;
    const H = 760;
    let tick = 0;
    let zoom = 1;
    let panX = 0;
    let panY = 0;
    let dragging = false;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let focusMode: "all" | "self" | "org" = "all";
    let focusOrgId = "";
    let privacyMode = false;
    let exporting = false;
    let svgElement: SVGSVGElement | null = null;
    const EXPORT_SCALE = 6;
    const EXPORT_PADDING = 110;

    $: focusChoices = [
        { value: "all", label: "全部关系" },
        { value: "self", label: "以我为中心", disabled: !selfDocId },
        { value: "org", label: "按组织", disabled: !focusOptions.length },
    ];
    $: orgChoices = focusOptions.map((organization) => ({ value: organization.id, label: organization.shortName || organization.name, keywords: `${organization.name} ${organization.shortName}` }));

    function maskName(name: string): string {
        const chars = Array.from(name.trim());
        if (!chars.length) return "**";
        return chars[0] + "**";
    }

    function nodeText(node: Node, privacy: boolean): string {
        return node.type === "person" && privacy ? maskName(node.label) : node.label;
    }

    function nodeTitle(node: Node, privacy: boolean): string {
        if (node.type === "org") return `${node.label}${node.organization?.shortName ? `（${node.organization.shortName}）` : ""} · ${node.organization ? orgKindLabel(node.organization.kind) : ""}`;
        return `${nodeText(node, privacy)}${node.contact?.docId === selfDocId ? " · 我" : ""}`;
    }

    function focusData(
        allContacts: Contact[],
        allOrganizations: Organization[],
        allMemberships: OrgMembership[],
        currentSelfDocId: string,
        mode: "all" | "self" | "org",
        orgId: string,
    ) {
        if (mode === "all") {
            return { contacts: allContacts, organizations: allOrganizations, memberships: allMemberships };
        }
        const itemToDoc = new Map(allContacts.map((contact) => [contact.itemId, contact.docId]));
        const keptDocs = new Set<string>();
        let keptOrgIds = new Set<string>();

        if (mode === "self" && currentSelfDocId) {
            const self = allContacts.find((contact) => contact.docId === currentSelfDocId);
            if (!self) return { contacts: [], organizations: [], memberships: [] };
            keptDocs.add(self.docId);
            for (const itemId of self.relatedItemIds) {
                const docId = itemToDoc.get(itemId);
                if (docId) keptDocs.add(docId);
            }
            const selfMemberships = allMemberships.filter((membership) => membership.personDocId === self.docId);
            keptOrgIds = new Set(selfMemberships.map((membership) => membership.orgId));
            for (const membership of allMemberships) {
                if (keptOrgIds.has(membership.orgId)) keptDocs.add(membership.personDocId);
            }
        } else if (mode === "org" && orgId) {
            keptOrgIds.add(orgId);
            for (const membership of allMemberships) {
                if (membership.orgId === orgId) keptDocs.add(membership.personDocId);
            }
        } else {
            return { contacts: allContacts, organizations: allOrganizations, memberships: allMemberships };
        }

        return {
            contacts: allContacts.filter((contact) => keptDocs.has(contact.docId)),
            organizations: allOrganizations.filter((organization) => keptOrgIds.has(organization.id)),
            memberships: allMemberships.filter((membership) => keptDocs.has(membership.personDocId) && keptOrgIds.has(membership.orgId)),
        };
    }

    $: focusOptions = organizations.filter((organization) => memberships.some((membership) => membership.orgId === organization.id));
    $: if (focusMode === "org" && !focusOptions.some((organization) => organization.id === focusOrgId)) {
        focusOrgId = focusOptions[0]?.id ?? "";
    }
    $: viewData = focusData(contacts, organizations, memberships, selfDocId, focusMode, focusOrgId);
    $: dense = graph.edges.length > graph.nodes.length * 1.45;

    interface Node {
        id: string;
        type: "person" | "org";
        label: string;
        x: number;
        y: number;
        vx: number;
        vy: number;
        degree: number;
        radius?: number;
        contact?: Contact;
        organization?: Organization;
        fixed?: boolean;
        fx?: number | null;
        fy?: number | null;
        index?: number;
    }

    interface Edge {
        a: string;
        b: string;
        kind: "relation" | "org";
        status?: OrgMembership["status"];
        label: string;
        path?: string;
    }


    interface Point {
        x: number;
        y: number;
    }

    const GROUP_ORDER = ["家人", "亲戚", "朋友", "同事", "同学", "客户", "合作", "其他"];
    const GROUP_COLORS: Array<[string[], string]> = [
        [["家人", "家庭"], "#d65b5b"],
        [["亲戚", "亲属"], "#d98aa8"],
        [["朋友"], "#e0a04a"],
        [["同事", "工作"], "#4f9d7a"],
        [["同学", "校友", "学生"], "#4f86c6"],
        [["客户"], "#8b6bb8"],
        [["合作", "合作伙伴"], "#3f9aa8"],
        [["其他", "其它"], "#8a8f98"],
        [["老师", "导师", "教授"], "#b58b2a"],
    ];
    const GROUP_PALETTE = ["#6f8fc9", "#c77d5a", "#6aa58a", "#b47bb5", "#c9a24f", "#7f9aa8"];

    function groupColor(group: string): string {
        const value = group.trim();
        if (!value) return "#95a1a8";
        for (const [keys, color] of GROUP_COLORS) {
            if (keys.some((key) => value.includes(key))) return color;
        }
        let hash = 0;
        for (let index = 0; index < value.length; index += 1) hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
        return GROUP_PALETTE[hash % GROUP_PALETTE.length];
    }

    function endpointRadius(node: Node): number {
        return node.type === "org" ? 18 : node.radius ?? 14;
    }

    function boundaryPoint(from: Node, to: Node): Point {
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const length = Math.max(1, Math.hypot(dx, dy));
        const radius = endpointRadius(from);
        return { x: from.x + (dx / length) * radius, y: from.y + (dy / length) * radius };
    }

    function straightPath(a: Node, b: Node): string {
        const start = boundaryPoint(a, b);
        const end = boundaryPoint(b, a);
        return `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} L ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
    }

    function resolveCollisions(nodes: Node[], selfNode: Node | null): void {
        for (let pass = 0; pass < 30; pass += 1) {
            let moved = false;
            for (let i = 0; i < nodes.length; i += 1) {
                for (let j = i + 1; j < nodes.length; j += 1) {
                    const a = nodes[i];
                    const b = nodes[j];
                    const min = a.type === "org" || b.type === "org" ? 88 : 72;
                    let dx = b.x - a.x;
                    let dy = b.y - a.y;
                    let distance = Math.hypot(dx, dy);
                    if (distance >= min) continue;
                    if (distance < 0.01) {
                        dx = (i % 2 ? 1 : -1) * 0.5;
                        dy = (j % 2 ? 0.5 : -0.5);
                        distance = Math.hypot(dx, dy);
                    }
                    const push = (min - distance) / 2 + 0.5;
                    if (!(a === selfNode)) { a.x -= (dx / distance) * push; a.y -= (dy / distance) * push; }
                    if (!(b === selfNode)) { b.x += (dx / distance) * push; b.y += (dy / distance) * push; }
                    moved = true;
                }
            }
            if (!moved) break;
        }
    }

    function pointSegmentDistance(point: Point, a: Node, b: Node): number {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const length2 = dx * dx + dy * dy;
        if (length2 === 0) return Math.hypot(point.x - a.x, point.y - a.y);
        const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length2));
        return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
    }

    function segmentsOverlap(a: Node, b: Node, c: Node, d: Node): boolean {
        const area1 = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
        const area2 = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x);
        if (Math.abs(area1) > 8 || Math.abs(area2) > 8) return false;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const length2 = dx * dx + dy * dy;
        if (length2 < 1) return false;
        const tc = ((c.x - a.x) * dx + (c.y - a.y) * dy) / length2;
        const td = ((d.x - a.x) * dx + (d.y - a.y) * dy) / length2;
        return Math.max(0, Math.min(1, Math.max(tc, td))) - Math.max(0, Math.min(1, Math.min(tc, td))) > 0.08;
    }

    function separateEdges(nodes: Node[], edges: Edge[], index: Map<string, Node>, selfNode: Node | null): void {
        for (let pass = 0; pass < 16; pass += 1) {
            let moved = false;

            // 线不穿过非端点节点。
            for (const edge of edges) {
                const a = index.get(edge.a);
                const b = index.get(edge.b);
                if (!a || !b) continue;
                for (const node of nodes) {
                    if (node === a || node === b || node === selfNode) continue;
                    const distance = pointSegmentDistance(node, a, b);
                    if (distance >= (node.radius ?? 15) + 14) continue;
                    const dx = b.x - a.x;
                    const dy = b.y - a.y;
                    const length = Math.max(1, Math.hypot(dx, dy));
                    const side = (node.x - a.x) * (-dy / length) + (node.y - a.y) * (dx / length) >= 0 ? 1 : -1;
                    node.x += (-dy / length) * side * 3;
                    node.y += (dx / length) * side * 3;
                    moved = true;
                }
            }

            // 从同一节点发出的线，夹角不能过小，避免重合。
            for (const node of nodes) {
                const incident = edges.filter((edge) => edge.a === node.id || edge.b === node.id);
                for (let i = 0; i < incident.length; i += 1) {
                    for (let j = i + 1; j < incident.length; j += 1) {
                        const targetOf = (edge: Edge) => edge.a === node.id ? edge.b : edge.a;
                        const targetId = targetOf(incident[j]);
                        const target = index.get(targetId);
                        if (!target || target === selfNode) continue;
                        let delta = Math.atan2(target.y - node.y, target.x - node.x) - Math.atan2(
                            (index.get(targetOf(incident[i]))?.y ?? 0) - node.y,
                            (index.get(targetOf(incident[i]))?.x ?? 0) - node.x,
                        );
                        while (delta > Math.PI) delta -= Math.PI * 2;
                        while (delta < -Math.PI) delta += Math.PI * 2;
                        if (Math.abs(delta) >= 0.055) continue;
                        const angle = Math.atan2(target.y - node.y, target.x - node.x) + (delta >= 0 ? 0.055 : -0.055);
                        const radius = Math.hypot(target.x - node.x, target.y - node.y);
                        target.x = node.x + Math.cos(angle) * radius;
                        target.y = node.y + Math.sin(angle) * radius;
                        moved = true;
                    }
                }
            }

            // 不相交的边完全重合时，轻推一个端点。
            for (let i = 0; i < edges.length; i += 1) {
                for (let j = i + 1; j < edges.length; j += 1) {
                    const first = edges[i];
                    const second = edges[j];
                    if (second.a === first.a || second.a === first.b || second.b === first.a || second.b === first.b) continue;
                    const a = index.get(first.a);
                    const b = index.get(first.b);
                    const c = index.get(second.a);
                    const d = index.get(second.b);
                    if (!a || !b || !c || !d || !segmentsOverlap(a, b, c, d)) continue;
                    const target = [c, d].find((node) => node !== selfNode);
                    if (!target) continue;
                    const dx = b.x - a.x;
                    const dy = b.y - a.y;
                    const length = Math.max(1, Math.hypot(dx, dy));
                    target.x += (-dy / length) * 6;
                    target.y += (dx / length) * 6;
                    moved = true;
                }
            }

            if (!moved) break;
            resolveCollisions(nodes, selfNode);
        }
    }

    function separateComponents(nodes: Node[], edges: Edge[], index: Map<string, Node>, selfNode: Node | null): void {
        const parent = new Map(nodes.map((node) => [node.id, node.id]));
        const find = (id: string): string => {
            let current = id;
            while (parent.get(current) !== current) {
                const next = parent.get(current)!;
                parent.set(current, parent.get(next)!);
                current = next;
            }
            return current;
        };
        const union = (a: string, b: string) => {
            const ra = find(a);
            const rb = find(b);
            if (ra !== rb) parent.set(rb, ra);
        };
        for (const edge of edges) union(edge.a, edge.b);

        const groups = new Map<string, Node[]>();
        for (const node of nodes) {
            const root = find(node.id);
            const list = groups.get(root) ?? [];
            list.push(node);
            groups.set(root, list);
        }
        const components = [...groups.values()].filter((group) => group.length > 0);
        if (components.length < 2) return;
        // 主组始终取节点最多的连通组，游离组围绕它拉开。
        const main = components.reduce((largest, group) => group.length > largest.length ? group : largest);

        const centroid = (group: Node[]) => ({
            x: group.reduce((sum, node) => sum + node.x, 0) / group.length,
            y: group.reduce((sum, node) => sum + node.y, 0) / group.length,
        });
        const radius = (group: Node[]) => {
            const center = centroid(group);
            return Math.max(...group.map((node) => Math.hypot(node.x - center.x, node.y - center.y) + (node.radius ?? 15))) + 28;
        };

        for (let pass = 0; pass < 50; pass += 1) {
            let moved = false;
            for (let i = 0; i < components.length; i += 1) {
                for (let j = i + 1; j < components.length; j += 1) {
                    const a = components[i];
                    const b = components[j];
                    const ca = centroid(a);
                    const cb = centroid(b);
                    let dx = cb.x - ca.x;
                    let dy = cb.y - ca.y;
                    let distance = Math.hypot(dx, dy);
                    const gap = a === main || b === main ? 240 : 96;
                    const min = radius(a) + radius(b) + gap;
                    if (distance >= min) continue;
                    if (distance < 0.01) {
                        const angle = (i * 1.7 + j * 2.3) % (Math.PI * 2);
                        dx = Math.cos(angle);
                        dy = Math.sin(angle);
                        distance = 1;
                    }
                    const ux = dx / distance;
                    const uy = dy / distance;
                    const push = (min - distance) / 2 + 1;
                    const aSelf = selfNode ? a.includes(selfNode) : false;
                    const bSelf = selfNode ? b.includes(selfNode) : false;
                    if (aSelf && !bSelf) {
                        for (const node of b) { node.x += ux * push * 2; node.y += uy * push * 2; }
                    } else if (bSelf && !aSelf) {
                        for (const node of a) { node.x -= ux * push * 2; node.y -= uy * push * 2; }
                    } else {
                        for (const node of a) { node.x -= ux * push; node.y -= uy * push; }
                        for (const node of b) { node.x += ux * push; node.y += uy * push; }
                    }
                    moved = true;
                }
            }
            if (!moved) break;
        }

        // 仅靠最小间距时，力导向可能已经把组件放得更远，改间距不会生效。
        // 这里主动把每个游离组从主组质心继续外推，确保主组与游离组的距离真实增大。
        const mainCenter = centroid(main);
        const mainRadius = radius(main);
        for (const group of components) {
            if (group === main) continue;
            const center = centroid(group);
            let dx = center.x - mainCenter.x;
            let dy = center.y - mainCenter.y;
            let distance = Math.hypot(dx, dy);
            if (distance < 0.01) {
                const angle = (group.length * 1.618) % (Math.PI * 2);
                dx = Math.cos(angle);
                dy = Math.sin(angle);
                distance = 1;
            }
            const target = mainRadius + radius(group) + 20;
            const adjust = target - distance;
            if (Math.abs(adjust) < 0.5) continue;
            const ux = dx / distance;
            const uy = dy / distance;
            for (const node of group) {
                node.x += ux * adjust;
                node.y += uy * adjust;
            }
        }
    }

    function build(contacts: Contact[], organizations: Organization[], memberships: OrgMembership[], seed: number, selfDocId: string): { nodes: Node[]; edges: Edge[] } {
        const personNodes = new Map<string, Node>();
        const orgNodes = new Map<string, Node>();
        const membershipOrgIds = new Set(memberships.map((membership) => membership.orgId));

        for (const contact of contacts) {
            personNodes.set(contact.docId, {
                id: `person-${contact.docId}`,
                type: "person",
                label: contact.name,
                x: 0, y: 0, vx: 0, vy: 0, degree: 0,
                contact,
            });
        }
        for (const organization of organizations) {
            if (!membershipOrgIds.has(organization.id)) continue;
            orgNodes.set(organization.id, {
                id: `org-${organization.id}`,
                type: "org",
                label: organization.name,
                x: 0, y: 0, vx: 0, vy: 0, degree: 0,
                organization,
            });
        }

        const edges: Edge[] = [];
        const relationSeen = new Set<string>();
        for (const contact of contacts) {
            for (const targetItemId of contact.relatedItemIds) {
                const target = contacts.find((item) => item.itemId === targetItemId);
                if (!target || target.itemId === contact.itemId) continue;
                const key = [contact.docId, target.docId].sort().join("|");
                if (relationSeen.has(key)) continue;
                relationSeen.add(key);
                edges.push({ a: `person-${contact.docId}`, b: `person-${target.docId}`, kind: "relation", label: "相关人" });
            }
        }

        const membershipSeen = new Map<string, Edge>();
        for (const membership of memberships) {
            const person = personNodes.get(membership.personDocId);
            const org = orgNodes.get(membership.orgId);
            if (!person || !org) continue;
            const key = `${person.id}|${org.id}`;
            const previous = membershipSeen.get(key);
            if (previous) {
                if (previous.status !== "current" && membership.status === "current") previous.status = "current";
                continue;
            }
            const edge: Edge = {
                a: person.id,
                b: org.id,
                kind: "org",
                status: membership.status,
                label: `${person.label} · ${org.label} · ${membership.status === "current" ? "当前" : "已离开"}`,
            };
            membershipSeen.set(key, edge);
            edges.push(edge);
        }

        const nodes = [...personNodes.values(), ...orgNodes.values()];
        const index = new Map(nodes.map((node) => [node.id, node]));
        for (const edge of edges) {
            const a = index.get(edge.a);
            const b = index.get(edge.b);
            if (a) a.degree += 1;
            if (b) b.degree += 1;
        }

        const personDegrees = nodes.filter((node) => node.type === "person").map((node) => node.degree);
        const maxPersonDegree = Math.max(1, ...personDegrees);
        for (const node of nodes) {
            if (node.type === "org") {
                node.radius = 18;
                continue;
            }
            const scaled = 7 + Math.sqrt(node.degree / maxPersonDegree) * 8;
            node.radius = node.contact?.docId === selfDocId ? 17 : Math.min(15, scaled);
        }

        const selfNode = selfDocId ? nodes.find((node) => node.type === "person" && node.contact?.docId === selfDocId) ?? null : null;

        // 紧凑的力导向布局：边负责收拢，节点碰撞负责不重合。
        nodes.forEach((node, position) => {
            const angle = (position / Math.max(1, nodes.length)) * Math.PI * 2 + seed * 0.61;
            const radius = 70 + (position % 5) * 32;
            node.x = W / 2 + Math.cos(angle) * radius;
            node.y = H / 2 + Math.sin(angle) * radius;
            node.vx = 0;
            node.vy = 0;
        });
        if (selfNode) {
            selfNode.x = W / 2;
            selfNode.y = H / 2;
            selfNode.fx = W / 2;
            selfNode.fy = H / 2;
        }

        const links = edges.map((edge) => ({ source: edge.a, target: edge.b, kind: edge.kind }));
        const simulation = forceSimulation(nodes as any)
            .force("link", forceLink(links as any)
                .id((node: any) => node.id)
                .distance((link: any) => (link.kind === "org" ? 88 : 108))
                .strength(0.86))
            .force("charge", forceManyBody().strength(-230).distanceMax(420))
            .force("center", forceCenter(W / 2, H / 2))
            .force("x", forceX(W / 2).strength(0.045))
            .force("y", forceY(H / 2).strength(0.045))
            .force("collide", forceCollide((node: any) => (node.type === "org" ? 38 : 30)).iterations(4))
            .stop();
        for (let iteration = 0; iteration < 380; iteration += 1) simulation.tick();
        simulation.stop();

        if (selfNode) {
            selfNode.x = W / 2;
            selfNode.y = H / 2;
            selfNode.vx = 0;
            selfNode.vy = 0;
            selfNode.fx = W / 2;
            selfNode.fy = H / 2;
            selfNode.fixed = true;
        }
        resolveCollisions(nodes, selfNode);
        separateComponents(nodes, edges, index, selfNode);
        separateEdges(nodes, edges, index, selfNode);
        resolveCollisions(nodes, selfNode);

        return { nodes, edges: edges.map((edge) => {
            const a = index.get(edge.a);
            const b = index.get(edge.b);
            return a && b ? { ...edge, path: straightPath(a, b) } : edge;
        }) };
    }

    let graphCache: { key: string; value: ReturnType<typeof build> } | null = null;
    function buildCached(contacts: Contact[], organizations: Organization[], memberships: OrgMembership[], seed: number, selfDocId: string) {
        const key = JSON.stringify([
            contacts.map((contact) => [contact.docId, contact.name, contact.group, contact.relatedItemIds]),
            organizations.map((org) => [org.id, org.name, org.shortName, org.type]),
            memberships.map((membership) => [membership.orgId, membership.personDocId, membership.status]),
            seed,
            selfDocId,
        ]);
        if (graphCache?.key === key) return graphCache.value;
        const value = build(contacts, organizations, memberships, seed, selfDocId);
        graphCache = { key, value };
        return value;
    }
    $: graph = buildCached(viewData.contacts, viewData.organizations, viewData.memberships, tick, selfDocId);
    $: orderedEdges = [...graph.edges].sort((a, b) => {
        const rank = (edge: Edge) => edge.kind === "relation" ? 2 : isActiveStatus(edge.status ?? "current") ? 1 : 0;
        return rank(a) - rank(b);
    });
    $: nodeIndex = new Map(graph.nodes.map((node) => [node.id, node]));
    $: searchNeedle = searchQuery.trim().toLowerCase();
    $: searchHighlight = (() => {
        if (!searchNeedle) return null;
        const matched = new Set<string>();
        for (const node of graph.nodes) {
            const values = node.type === "person"
                ? [node.contact?.name, node.contact?.englishName, node.contact?.org, node.contact?.title, node.contact?.group, ...(node.contact?.tags ?? [])]
                : [node.organization?.name, node.organization?.shortName, node.organization?.address];
            if (values.some((value) => value && value.toLowerCase().includes(searchNeedle))) matched.add(node.id);
        }
        const nodes = new Set(matched);
        const edges = new Set<string>();
        for (const edge of graph.edges) {
            if (!matched.has(edge.a) && !matched.has(edge.b)) continue;
            edges.add(`${edge.a}|${edge.b}|${edge.kind}`);
            nodes.add(edge.a);
            nodes.add(edge.b);
        }
        return { matched, nodes, edges };
    })();
    $: searchMatchCount = searchHighlight?.matched.size ?? 0;
    $: orgCount = graph.nodes.filter((node) => node.type === "org").length;
    $: baseFit = graphFit(graph.nodes);
    $: baseScale = baseFit.scale;
    $: basePanX = baseFit.x;
    $: basePanY = baseFit.y;
    $: personGroups = [...new Set(graph.nodes.filter((node) => node.type === "person").map((node) => node.contact?.group.trim() ?? "").filter(Boolean))]
        .sort((a, b) => {
            const left = GROUP_ORDER.indexOf(a);
            const right = GROUP_ORDER.indexOf(b);
            if (left !== -1 || right !== -1) return (left === -1 ? 99 : left) - (right === -1 ? 99 : right);
            return a.localeCompare(b, "zh-Hans-CN");
        });
    $: hasUngrouped = graph.nodes.some((node) => node.type === "person" && !node.contact?.group.trim());

    function graphFit(nodes: Node[]): { scale: number; x: number; y: number } {
        if (!nodes.length) return { scale: 1, x: 0, y: 0 };
        const padding = 42;
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const node of nodes) {
            const radius = (node.radius ?? 15) + 26;
            minX = Math.min(minX, node.x - radius);
            minY = Math.min(minY, node.y - radius);
            maxX = Math.max(maxX, node.x + radius);
            maxY = Math.max(maxY, node.y + radius);
        }
        const width = Math.max(1, maxX - minX);
        const height = Math.max(1, maxY - minY);
        const scale = Math.min(1, (W - padding * 2) / width, (H - padding * 2) / height);
        return {
            scale,
            x: (W - width * scale) / 2 - minX * scale,
            y: (H - height * scale) / 2 - minY * scale,
        };
    }

    function clampZoom(value: number): number {
        return Math.max(0.45, Math.min(3, value));
    }

    function zoomAt(factor: number, x = W / 2, y = H / 2) {
        const next = clampZoom(zoom * factor);
        if (next === zoom) return;
        panX = x - (x - panX) * (next / zoom);
        panY = y - (y - panY) * (next / zoom);
        zoom = next;
    }

    function fitGraph() {
        zoom = 1;
        panX = 0;
        panY = 0;
    }

    function svgPoint(event: MouseEvent | WheelEvent): Point {
        const svg = (event.currentTarget as SVGElement).ownerSVGElement ?? event.currentTarget as SVGElement;
        const rect = svg.getBoundingClientRect();
        return {
            x: ((event.clientX - rect.left) / rect.width) * W,
            y: ((event.clientY - rect.top) / rect.height) * H,
        };
    }

    function onWheel(event: WheelEvent) {
        event.preventDefault();
        const point = svgPoint(event);
        zoomAt(event.deltaY < 0 ? 1.12 : 1 / 1.12, point.x, point.y);
    }

    function onPointerDown(event: PointerEvent) {
        if (event.button !== 0) return;
        const target = event.target as Element | null;
        if (target?.closest(".rm-graph-node")) return;
        dragging = true;
        lastPointerX = event.clientX;
        lastPointerY = event.clientY;
        (event.currentTarget as SVGElement).setPointerCapture(event.pointerId);
    }

    function onPointerMove(event: PointerEvent) {
        if (!dragging) return;
        const svg = event.currentTarget as SVGElement;
        const rect = svg.getBoundingClientRect();
        panX += ((event.clientX - lastPointerX) / rect.width) * W;
        panY += ((event.clientY - lastPointerY) / rect.height) * H;
        lastPointerX = event.clientX;
        lastPointerY = event.clientY;
    }

    function onPointerUp(event: PointerEvent) {
        if (!dragging) return;
        dragging = false;
        try { (event.currentTarget as SVGElement).releasePointerCapture(event.pointerId); } catch { /* ignore */ }
    }
    function resolveVars(value: string, computed: CSSStyleDeclaration): string {
        return value.replace(/var\((--[\w-]+)(?:\s*,\s*([^)]+))?\)/g, (_match, name: string, fallback: string | undefined) => {
            return computed.getPropertyValue(name).trim() || fallback?.trim() || "";
        });
    }

    async function downloadGraph() {
        if (!svgElement || exporting) return;
        exporting = true;
        try {
            const computed = getComputedStyle(svgElement);
            const css = {
                bg: computed.getPropertyValue("--rm-graph-bg").trim() || "#ffffff",
                surface: computed.getPropertyValue("--rm-surface").trim() || "#ffffff",
                muted: computed.getPropertyValue("--rm-muted").trim() || "#64778c",
                primary: computed.getPropertyValue("--rm-primary").trim() || "#0a66c2",
                org: computed.getPropertyValue("--rm-graph-org").trim() || "#9ca3af",
                former: computed.getPropertyValue("--rm-graph-former").trim() || "#c3cbd2",
                related: computed.getPropertyValue("--rm-graph-related").trim() || "#4b5563",
                font: computed.fontFamily || "sans-serif",
            };
            const clone = svgElement.cloneNode(true) as SVGSVGElement;
            clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
            clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
            const exportWidth = W + EXPORT_PADDING * 2;
            const exportHeight = H + EXPORT_PADDING * 2;
            clone.setAttribute("width", String(exportWidth * EXPORT_SCALE));
            clone.setAttribute("height", String(exportHeight * EXPORT_SCALE));
            clone.setAttribute("viewBox", `${-EXPORT_PADDING} ${-EXPORT_PADDING} ${exportWidth} ${exportHeight}`);
            clone.setAttribute("shape-rendering", "geometricPrecision");
            clone.setAttribute("text-rendering", "geometricPrecision");
            // 把内联的 CSS 变量解析成实际颜色，导出的 SVG 才能独立渲染。
            clone.querySelectorAll("*").forEach((element) => {
                for (const attr of ["fill", "stroke", "style", "color"]) {
                    const value = element.getAttribute(attr);
                    if (value?.includes("var(")) element.setAttribute(attr, resolveVars(value, computed));
                }
            });
            const defs = clone.querySelector("defs") ?? document.createElementNS("http://www.w3.org/2000/svg", "defs");
            if (!defs.parentNode) clone.insertBefore(defs, clone.firstChild);
            const background = document.createElementNS("http://www.w3.org/2000/svg", "rect");
            background.setAttribute("x", String(-EXPORT_PADDING));
            background.setAttribute("y", String(-EXPORT_PADDING));
            background.setAttribute("width", String(exportWidth));
            background.setAttribute("height", String(exportHeight));
            background.setAttribute("fill", css.bg);
            const graphGroup = clone.querySelector("g");
            clone.insertBefore(background, graphGroup);
            const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
            style.textContent = `
                .rm-graph-edge { fill: none; stroke-linecap: round; stroke-linejoin: round; }
                .rm-graph-edge.current { stroke: ${css.org}; stroke-width: 1.1; opacity: .95; }
                .rm-graph-edge.former { stroke: ${css.former}; stroke-width: 1; stroke-dasharray: 4 5; opacity: .9; }
                .rm-graph-edge.relation { stroke: ${css.related}; stroke-width: 1.4; opacity: .95; }
                .rm-graph-node circle { stroke: ${css.surface}; stroke-width: 2.5; }
                .rm-graph-node.dim { opacity: .14; }
                .rm-graph-node.match circle:not(.rm-graph-self-ring) { stroke: ${css.primary}; stroke-width: 3.5; }
                .rm-graph-node.match rect { stroke-width: 2.8; }
                .rm-graph-self-ring { stroke: ${css.primary}; stroke-width: 2; opacity: .75; }
                .rm-graph-label { font-size: 10px; font-weight: 500; fill: ${css.muted}; font-family: ${css.font}; text-rendering: geometricPrecision; pointer-events: none; }
                .rm-graph-org-label { font-weight: 600; }
            `;
            clone.insertBefore(style, clone.firstChild);
            const source = new XMLSerializer().serializeToString(clone);
            const url = URL.createObjectURL(new Blob([source], { type: "image/svg+xml;charset=utf-8" }));
            const image = new Image();
            image.onload = () => {
                const canvas = document.createElement("canvas");
                canvas.width = exportWidth * EXPORT_SCALE;
                canvas.height = exportHeight * EXPORT_SCALE;
                const context = canvas.getContext("2d");
                if (!context) throw new Error("无法创建导出画布");
                context.imageSmoothingEnabled = true;
                context.imageSmoothingQuality = "high";
                context.drawImage(image, 0, 0, canvas.width, canvas.height);
                const link = document.createElement("a");
                link.download = `关系图谱-${new Date().toISOString().slice(0, 10)}.png`;
                link.href = canvas.toDataURL("image/png");
                link.click();
                URL.revokeObjectURL(url);
                exporting = false;
            };
            image.onerror = () => { URL.revokeObjectURL(url); exporting = false; };
            image.src = url;
        } catch {
            exporting = false;
        }
    }

</script>

<div class="rm-page">
    {#if contacts.length === 0}
        <div class="rm-empty">
            <div class="rm-empty-mark">◌</div>
            <strong>还没有联系人</strong>
            <p>先在联系人里建几个人，并在“编辑资料 → 相关人”里连线。</p>
        </div>
    {:else if graph.edges.length === 0}
        <div class="rm-empty">
            <div class="rm-empty-mark">◎</div>
            <strong>还没有关系连线</strong>
            <p>在「组织」页给联系人添加学校或单位经历，或在人物资料里添加相关人。</p>
        </div>
    {:else}
        <div class="rm-graph-wrap">
            <div class="rm-graph-toolbar">
                <Select className="rm-custom-graph" value={focusMode} options={focusChoices} ariaLabel="关系图谱范围" onchange={(next) => { focusMode = next as "all" | "self" | "org"; fitGraph(); }} />
                {#if focusMode === "org"}
                    <Select className="rm-custom-graph" searchable searchPlaceholder="搜索组织…" value={focusOrgId} options={orgChoices} ariaLabel="选择组织" onchange={(next) => { focusOrgId = next; fitGraph(); }} />
                {/if}
                {#if searchNeedle}
                    <span class="rm-hint">{searchMatchCount ? `匹配 ${searchMatchCount} 个节点` : "没有匹配的联系人或组织"}</span>
                {/if}
            </div>
            {#if focusMode === "all" && dense}
                <div class="rm-graph-notice">连线较密，建议切换「以我为中心」或「按组织」查看，避免整图难以阅读。</div>
            {/if}
            <div class="rm-graph-controls">
                <button class="rm-icon-btn {privacyMode ? 'active' : ''}" type="button" title={privacyMode ? "显示姓名" : "隐私模式：隐藏姓名"} aria-label={privacyMode ? "显示姓名" : "隐私模式：隐藏姓名"} aria-pressed={privacyMode} on:click={() => (privacyMode = !privacyMode)}>
                    {#if privacyMode}<EyeOff size={16} strokeWidth={1.8} />{:else}<Eye size={16} strokeWidth={1.8} />{/if}
                </button>
                <button class="rm-icon-btn" type="button" title="导出图片" aria-label="导出关系图谱图片" disabled={exporting} on:click={downloadGraph}>
                    <Download size={16} strokeWidth={1.8} />
                </button>
                <button class="rm-icon-btn" type="button" title="放大" aria-label="放大" on:click={() => zoomAt(1.2)}><ZoomIn size={16} strokeWidth={1.8} /></button>
                <button class="rm-icon-btn" type="button" title="缩小" aria-label="缩小" on:click={() => zoomAt(1 / 1.2)}><ZoomOut size={16} strokeWidth={1.8} /></button>
                <button class="rm-icon-btn" type="button" title="适应页面" aria-label="适应页面" on:click={fitGraph}><Maximize2 size={16} strokeWidth={1.8} /></button>
                <button class="rm-icon-btn" type="button" title="重新布局" aria-label="重新布局" on:click={() => (tick += 1)}><RefreshCw size={16} strokeWidth={1.8} /></button>
                <span class="rm-hint">{Math.round(zoom * 100)}%</span>
            </div>
            <span class="rm-chip rm-graph-count">{graph.nodes.length - orgCount} 人 · {orgCount} 个组织 · {graph.edges.length} 条连线</span>
            <svg
                bind:this={svgElement}
                class="rm-graph-svg {dragging ? 'dragging' : ''}"
                viewBox={`0 0 ${W} ${H}`}
                role="img"
                aria-label="联系人、组织与关系图谱"
                on:wheel|preventDefault={onWheel}
                on:pointerdown={onPointerDown}
                on:pointermove={onPointerMove}
                on:pointerup={onPointerUp}
                on:pointercancel={onPointerUp}
            >
                <defs>
                    {#each graph.nodes as node (node.id)}
                        {#if node.type === "org" && node.organization?.logo}
                            <clipPath id={`rm-logo-${node.organization.id}`}>
                                <rect x="-15" y="-15" width="30" height="30" rx="9" />
                            </clipPath>
                        {/if}
                    {/each}
                </defs>
                <g transform={`translate(${panX} ${panY}) scale(${zoom}) translate(${basePanX} ${basePanY}) scale(${baseScale})`}>
                {#each orderedEdges as edge (edge.a + edge.b + edge.kind)}
                    {@const a = nodeIndex.get(edge.a)}
                    {@const b = nodeIndex.get(edge.b)}
                    {#if a && b && edge.path}
                        <path
                            class="rm-graph-edge {edge.kind === 'relation' ? 'relation' : isActiveStatus(edge.status ?? 'current') ? 'current' : 'former'} {searchHighlight ? searchHighlight.edges.has(`${edge.a}|${edge.b}|${edge.kind}`) ? 'hot' : 'dim' : ''}"
                            d={edge.path}
                        >
                            <title>{edge.label}</title>
                        </path>
                    {/if}
                {/each}
                {#each graph.nodes as node (node.id)}
                    {#if node.type === "person"}
                        <g class="rm-graph-node {searchHighlight ? searchHighlight.matched.has(node.id) ? 'match' : searchHighlight.nodes.has(node.id) ? 'near' : 'dim' : ''}" transform={`translate(${node.x},${node.y})`} role="button" tabindex="0" on:click={() => node.contact && onOpenPerson(node.contact)} on:keydown={(event) => event.key === "Enter" && node.contact && onOpenPerson(node.contact)}>
                            <title>{nodeTitle(node, privacyMode)}</title>
                            {#if node.contact?.docId === selfDocId}<circle class="rm-graph-self-ring" r={(node.radius ?? 12) + 7} fill="none" />{/if}
                            <circle r={node.radius ?? 10} fill={groupColor(node.contact?.group ?? "")} />
                            <text x="0" y={(node.radius ?? 10) + 15} text-anchor="middle" class="rm-graph-label">{nodeText(node, privacyMode)}{node.contact?.docId === selfDocId ? " · 我" : ""}</text>
                        </g>
                    {:else}
                        <g class="rm-graph-node rm-graph-org {searchHighlight ? searchHighlight.matched.has(node.id) ? 'match' : searchHighlight.nodes.has(node.id) ? 'near' : 'dim' : ''}" transform={`translate(${node.x},${node.y})`} role="button" tabindex="0" on:click={() => node.organization && onOpenOrg(node.organization)} on:keydown={(event) => event.key === "Enter" && node.organization && onOpenOrg(node.organization)}>
                            <title>{nodeTitle(node, privacyMode)}</title>
                            {#if node.organization?.logo}
                                <rect x="-16" y="-16" width="32" height="32" rx="10" fill="var(--rm-surface)" stroke="var(--rm-primary)" />
                                <image href={node.organization.logo} x="-15" y="-15" width="30" height="30" clip-path={`url(#rm-logo-${node.organization.id})`} preserveAspectRatio="xMidYMid slice" />
                            {:else}
                                <rect x="-15" y="-15" width="30" height="30" rx="9" fill="var(--rm-surface)" stroke="var(--rm-primary)" stroke-width="1.6" />
                                <text x="0" y="5" text-anchor="middle" fill="var(--rm-primary)" style="font-size:13px;font-weight:700">{(node.organization?.shortName || node.label).slice(0, 1)}</text>
                            {/if}
                            <text x="0" y="34" text-anchor="middle" class="rm-graph-label rm-graph-org-label">{node.organization?.shortName || node.label}</text>
                        </g>
                    {/if}
                {/each}
                </g>
            </svg>
        </div>
        <div class="rm-graph-legend">
            <span><i class="line relation"></i>相关人（重点）</span>
            <span><i class="line current"></i>当前组织（在读 / 在职）</span>
            <span><i class="line former"></i>已毕业 / 离职（弱化）</span>
            <span class="rm-hint">点击组织节点可管理成员与日期</span>
        </div>
        {#if personGroups.length || hasUngrouped}
            <div class="rm-graph-groups">
                <span class="rm-hint">分组颜色</span>
                {#each personGroups.slice(0, 10) as group (group)}
                    <span><i class="dot" style={`background:${groupColor(group)}`}></i>{group}</span>
                {/each}
                {#if hasUngrouped}
                    <span><i class="dot" style={`background:${groupColor("")}`}></i>未分组</span>
                {/if}
            </div>
        {/if}
    {/if}
</div>

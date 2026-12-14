import { build, loadConfigFromFile } from "vite";
import { writeFileSync } from "node:fs";

const loaded = await loadConfigFromFile({ command: "build", mode: "production" });
const config = loaded?.config ?? {};
const rows = [];
const result = await build({
    ...config,
    configFile: false,
    plugins: [
        ...(config.plugins ?? []),
        {
            name: "mankeep-bundle-report",
            generateBundle(_options, bundle) {
                for (const output of Object.values(bundle)) {
                    if (output.type !== "chunk") continue;
                    for (const [id, module] of Object.entries(output.modules ?? {})) {
                        const size = module.renderedLength ?? module.code?.length ?? 0;
                        rows.push({ chunk: output.fileName, id, size });
                    }
                }
            },
        },
    ],
    build: { ...config.build, write: false },
});
const totals = new Map();
for (const row of rows) {
    const key = row.id.includes("node_modules/.pnpm/") ? row.id.split("node_modules/.pnpm/")[1].split("/")[0] : row.id.replace(process.cwd() + "/", "");
    totals.set(key, (totals.get(key) ?? 0) + row.size);
}
const sorted = [...totals].sort((a, b) => b[1] - a[1]).slice(0, 25);
console.log("module\tsize");
for (const [name, size] of sorted) console.log(`${name}\t${size}`);
writeFileSync("bundle-report.json", JSON.stringify({ generatedAt: new Date().toISOString(), rows, sorted }, null, 2));

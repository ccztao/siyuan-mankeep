import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

export default defineConfig(({ mode }) => {
    const dev = mode === "development";
    return {
        plugins: [svelte()],
        publicDir: "public",
        build: {
            outDir: dev ? "dev" : "dist",
            emptyOutDir: true,
            minify: !dev,
            sourcemap: dev ? "inline" : false,
            lib: {
                entry: "src/index.ts",
                formats: ["cjs"],
                fileName: () => "index.js",
                cssFileName: "index",
            },
            rollupOptions: {
                external: ["siyuan"],
                output: {
                    entryFileNames: "index.js",
                    assetFileNames: "[name][extname]",
                    codeSplitting: false,
                },
            },
        },
    };
});

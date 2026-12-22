import { cp, rename, writeFile, readFile, readdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";

// The existing Render service runs only "npm run build" on a fresh checkout.
if (process.env.RENDER === "true") {
  execFileSync("npm", ["ci", "--include=dev", "--no-audit", "--no-fund"], {
    stdio: "inherit",
  });
}
const { build } = await import("vite");
const { output } = await build({
  build: { rolldownOptions: { input: "landing.html" } },
});
await rename("dist/landing.html", "dist/index.html");
const studioFiles = [
  "style.css",
  "app.js",
  "reader.js",
  "stories.js",
  "manifest.webmanifest",
  "assets",
];
await Promise.all(
  studioFiles.map((path) => cp(path, "dist/" + path, { recursive: true })),
);

// Include the fingerprinted client files in the service worker's offline cache.
const clientFiles = output
  .map((file) => "./" + file.fileName)
  .filter((name) => name !== "./landing.html");
clientFiles.push(
  "./star.svg",
  // Old collection artwork stays available by URL, but no longer ships in the offline shelf.
  ...(await readdir("public/art"))
    .filter(
      (file) => !/^(cover|scene)-[0-9]+\.webp$|-(3d|cartoon)\b/.test(file),
    )
    .map((file) => "./art/" + file),
  ...(await readdir("public/cast")).map((file) => "./cast/" + file),
);
const worker = await readFile("sw.js", "utf8");
await writeFile(
  "dist/sw.js",
  "self.clientFiles = " + JSON.stringify(clientFiles) + ";\n" + worker,
);

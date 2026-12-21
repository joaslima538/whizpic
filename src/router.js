// Keep the two global stylesheets and event handlers isolated. Only crossing
// between the public site and the studio needs a fresh document.
const isStudio = () =>
  location.hash.startsWith("#/") && location.hash.length > 2;
const inStudio = isStudio();
window.addEventListener("hashchange", (event) => {
  if (inStudio !== isStudio()) {
    event.stopImmediatePropagation();
    location.reload();
  }
});

if (inStudio) {
  const styles = [
    "/style.css",
    "/assets/piloto/pilot.css",
    "/assets/piloto/studio.css",
    "/assets/piloto/admin.css",
  ];
  await Promise.all(
    styles.map(
      (href) =>
        new Promise((resolve) => {
          const link = document.createElement("link");
          link.rel = "stylesheet";
          link.href = href;
          link.onload = link.onerror = resolve;
          document.head.append(link);
        }),
    ),
  );
  document
    .getElementById("root")
    .replaceWith(document.getElementById("studio-shell").content);
  await import(/* @vite-ignore */ "/app.js");
} else {
  const hero = document.createElement("link");
  hero.rel = "preload";
  hero.as = "image";
  hero.href = "/art/hero-realista.webp";
  document.head.append(hero);
  await import("./main.jsx");
  if ("serviceWorker" in navigator)
    navigator.serviceWorker.register("/sw.js").catch(() => {});
}

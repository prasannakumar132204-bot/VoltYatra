// Use a local placeholder when a publisher hotlink is blocked or removed.
export function fallbackMedia(event) {
  const image = event.currentTarget;
  if (image.dataset.fallbackApplied === "true") return;
  image.dataset.fallbackApplied = "true";
  image.src = "/media-unavailable.svg";
  image.alt = `${image.alt || "Media"} (source unavailable; local placeholder shown)`;
  image.classList.add("vx-media-fallback");
}

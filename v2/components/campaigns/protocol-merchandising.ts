const assets = "/assets/christmas-2026";

export const protocolEditionCovers = {
  bundle: assets + "/edition-bundle-exclusive.webp",
  preset: assets + "/edition-preset-color-match.webp",
  project: assets + "/edition-project-main.webp",
  free: assets + "/edition-free-color-match.webp",
} as const;

export const protocolEditionAnchors = {
  bundle: "protocol-bundle",
  preset: "protocol-preset",
  project: "protocol-project",
  free: "protocol-free-starter",
} as const;

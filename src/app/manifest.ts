import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "IronLog – Gym Tracker",
    short_name: "IronLog",
    description: "Trainingspläne, Live-Training, Fortschritt und Körperdaten.",
    lang: "de",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b0b0d",
    theme_color: "#0b0b0d",
    categories: ["health", "fitness", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    shortcuts: [
      { name: "Training starten", url: "/training", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Gewicht eintragen", url: "/koerper", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}

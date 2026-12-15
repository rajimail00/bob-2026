"use client";

import { useEffect, useRef, useState } from "react";
import type { Job } from "@/lib/portal-types";
import { usePortalI18n } from "@/lib/portal-i18n";
import { JobCard } from "./JobCard";

declare global {
  interface Window {
    google?: any;
    __bobGoogleMapsPromise?: Promise<void>;
  }
}

const categoryGlyphs: Record<string, string> = {
  "elderly-care": "♥",
  gastronomy: "♨",
  pets: "♞",
  beauty: "✦",
  assistance: "▣",
  education: "▤",
  transport: "➜",
  entertainment: "♫",
  cleaning: "✧",
  security: "◆",
  repair: "⚒",
  it: "⌘",
  gardening: "❧",
  childcare: "☺",
  handyman: "⌂",
};

function loadGoogleMaps(key: string) {
  if (window.google?.maps) return Promise.resolve();
  if (window.__bobGoogleMapsPromise) return window.__bobGoogleMapsPromise;
  window.__bobGoogleMapsPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Google Maps could not be loaded."));
    document.head.appendChild(script);
  });
  return window.__bobGoogleMapsPromise;
}

function buildPinSvgDataUrl(slug: string, isSelected: boolean, isEmergency: boolean) {
  const glyph = categoryGlyphs[slug] ?? "•";
  const bg = isSelected ? "#4F8266" : "#FFFFFF";
  const fg = isSelected ? "#FFFFFF" : "#4F8266";
  const ring = isEmergency ? "#C1554B" : "#4F8266";
  const ringWidth = isEmergency ? 3.5 : 2.5;
  const badge = isEmergency
    ? `<circle cx="38" cy="10" r="8" fill="#C1554B" stroke="#FFFFFF" stroke-width="2"/><text x="38" y="13.5" text-anchor="middle" font-size="10" font-weight="700" fill="#FFFFFF" font-family="Inter, Arial, sans-serif">!</text>`
    : "";

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="54" viewBox="0 0 48 54">
    <path d="M24 50 C24 50 40 33 40 21 A16 16 0 1 0 8 21 C8 33 24 50 24 50 Z" fill="${bg}" stroke="${ring}" stroke-width="${ringWidth}"/>
    <text x="24" y="25" text-anchor="middle" font-size="15" font-weight="700" fill="${fg}" font-family="Inter, Arial, sans-serif">${glyph}</text>
    ${badge}
  </svg>`;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export function GoogleJobMap({
  jobs,
  userCoords,
  radiusKm = 18,
}: {
  jobs: Job[];
  userCoords: { lat: number; lng: number } | null;
  radiusKm?: number;
}) {
  const { t, locale } = usePortalI18n();
  const container = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  const selectedJob = jobs.find((job) => job._id === selectedJobId) ?? null;

  useEffect(() => {
    if (!key || !container.current) return;
    let active = true;
    loadGoogleMaps(key)
      .then(() => {
        if (!active || !container.current || !window.google?.maps) return;
        const first = jobs[0]?.location.coordinates;
        const center = userCoords ?? (first ? { lng: first[0], lat: first[1] } : { lat: 51.1657, lng: 10.4515 });
        const map = new window.google.maps.Map(container.current, {
          center,
          zoom: userCoords || first ? 12 : 6,
          mapTypeControl: false,
          fullscreenControl: false,
          streetViewControl: false,
        });

        map.addListener("click", () => setSelectedJobId(null));

        if (userCoords) {
          new window.google.maps.Circle({
            map,
            center: userCoords,
            radius: radiusKm * 1000,
            fillColor: "#4F8266",
            fillOpacity: 0.14,
            strokeColor: "#4F8266",
            strokeOpacity: 0.78,
            strokeWeight: 2,
            clickable: false,
          });
          new window.google.maps.Marker({
            map,
            position: userCoords,
            title: "Your location",
            icon: {
              path: window.google.maps.SymbolPath.CIRCLE,
              scale: 7,
              fillColor: "#4285F4",
              fillOpacity: 1,
              strokeColor: "#fff",
              strokeWeight: 3,
            },
          });
        }

        const bounds = new window.google.maps.LatLngBounds();
        jobs.forEach((job) => {
          const position = { lng: job.location.coordinates[0], lat: job.location.coordinates[1] };
          bounds.extend(position);
          const isSelected = job._id === selectedJobId;
          const markerUrl = job.isEmergency
            ? buildPinSvgDataUrl(job.categoryId.slug, isSelected, true)
            : `/map-markers/${encodeURIComponent(job.categoryId.slug || "other")}-${isSelected ? "selected" : "default"}.png`;
          const marker = new window.google.maps.Marker({
            map,
            position,
            title: job.title,
            zIndex: job.isEmergency ? 4 : isSelected ? 3 : 2,
            icon: {
              url: markerUrl,
              scaledSize: new window.google.maps.Size(44, 50),
              anchor: new window.google.maps.Point(22, 46),
            },
          });
          marker.addListener("click", () => setSelectedJobId(job._id));
        });

        if (!userCoords && jobs.length > 1) map.fitBounds(bounds, 55);
      })
      .catch((value) => setError(value instanceof Error ? value.message : "Google Maps could not be loaded."));
    return () => {
      active = false;
    };
  }, [jobs, key, radiusKm, selectedJobId, userCoords]);

  if (!key) {
    return (
      <div className="map-setup-state">
        <strong>Google Maps needs configuration</strong>
        <p>
          Add a browser-restricted <code>NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> to <code>apps/admin/.env.local</code>,
          then restart the website.
        </p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="map-setup-state error">
        <strong>Map unavailable</strong>
        <p>{error}</p>
      </div>
    );
  }

  return (
    <div className="map-stage">
      <div ref={container} className="google-job-map" aria-label="Map of available jobs" />
      {selectedJob ? (
        <div className="map-bottom-card">
          <JobCard job={selectedJob} locale={locale} />
          <button
            type="button"
            className="map-bottom-card-close"
            aria-label={t("filters.closePreview") || "Close preview"}
            onClick={() => setSelectedJobId(null)}
          >
            ×
          </button>
        </div>
      ) : null}
    </div>
  );
}

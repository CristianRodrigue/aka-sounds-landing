"use client";

import { useState, useSyncExternalStore } from "react";
import styles from "./protocol-hero.module.css";

const motionQuery = "(prefers-reduced-motion: no-preference)";
const previewVideo = "/assets/christmas-2026/protocol-hero-preview-60fps.mp4";

function subscribeToMotionPreference(onChange: () => void) {
  const query = window.matchMedia(motionQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function motionAllowed() {
  return window.matchMedia(motionQuery).matches;
}

export function ProtocolHeroVideoPreview() {
  const allowMotion = useSyncExternalStore(subscribeToMotionPreference, motionAllowed, () => false);
  const [playing, setPlaying] = useState(false);

  if (!allowMotion) return null;

  return (
    <video
      className={styles.sceneVideo}
      data-playing={playing}
      src={previewVideo}
      width={1280}
      height={720}
      autoPlay
      muted
      loop
      playsInline
      onPlaying={() => setPlaying(true)}
      onEmptied={() => setPlaying(false)}
      onError={() => setPlaying(false)}
    />
  );
}

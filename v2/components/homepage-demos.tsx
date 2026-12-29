"use client";

import { useEffect, useRef, useState } from "react";
import { protocolTrackDemos } from "./campaigns/protocol-track-demos";
import { demoEvent } from "@/lib/store-analytics";
import productStyles from "./campaigns/protocol-product.module.css";
import styles from "./homepage-demos.module.css";

export function HomepageDemos() {
  const audio = useRef<HTMLAudioElement>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const track = protocolTrackDemos[index];

  useEffect(() => {
    const player = audio.current;
    return () => player?.pause();
  }, []);

  function play(player: HTMLAudioElement, selection = track) {
    setFailed(false);
    if (player.getAttribute("src") !== selection.url) player.src = selection.url;
    else if (player.error) player.load();
    player.play().catch((error) => {
      if (error.name !== "AbortError") setFailed(true);
    });
  }

  function toggle() {
    const player = audio.current;
    if (!player) return;
    if (!player.paused) return player.pause();
    play(player);
  }

  function skip(step: number) {
    const player = audio.current;
    if (!player) return;
    const resume = !player.paused;
    const next = (index + step + protocolTrackDemos.length) % protocolTrackDemos.length;
    setFailed(false);
    setIndex(next);
    // Keep playback inside the button gesture, including on mobile Safari.
    if (resume) play(player, protocolTrackDemos[next]);
  }

  return (
    <div className={styles.player} role="group" aria-label="Hard Dance Protocol demos">
      <audio ref={audio} preload="none"
        onPlaying={e => demoEvent(e.currentTarget, track.name, "home")}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onEnded={e => { setPlaying(false); demoEvent(e.currentTarget, track.name, "home", true); }}
        onError={() => { setPlaying(false); setFailed(true); }} />
      <button type="button" className={styles.skip} onClick={() => skip(-1)} aria-label="Previous demo">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 4h2v12H3zM16 4 6 10l10 6z" /></svg>
      </button>
      <button type="button" className={`${productStyles.metalButton} ${styles.play}`} onClick={toggle}
        aria-label={`${failed ? "Retry" : playing ? "Pause" : "Play"} ${track.name} demo`}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d={playing ? "M4 3h4v14H4zM12 3h4v14h-4z" : "M5 2 18 10 5 18z"} /></svg>
        <strong aria-live="polite" aria-atomic="true">
          <small>{failed ? "RETRY DEMO" : playing ? "NOW PLAYING" : "PLAY DEMO"} · 0{index + 1} / 0{protocolTrackDemos.length}</small>
          {track.name.split(" (")[0]}
        </strong>
        <span className={styles.duration}>{track.duration}</span>
      </button>
      <button type="button" className={styles.skip} onClick={() => skip(1)} aria-label="Next demo">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M15 4h2v12h-2zM4 4l10 6-10 6z" /></svg>
      </button>
    </div>
  );
}

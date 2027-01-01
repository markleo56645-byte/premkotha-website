"use client";
import { useEffect, useRef } from "react";

/**
 * HLS-ready player: .m3u8 streams play through hls.js (native HLS on
 * Safari), MP4 plays directly. Video files live in separate storage/CDN;
 * only the URL comes from the database/API.
 */
export default function VideoPlayer({
  // v37: only the active (autoPlay) slide preloads; neighbours that
  // mount a player without autoplay fetch nothing until played.
  src,
  autoPlay = false,
  // v39: suspended by parent (e.g. For You feed under the main series
  // player) — pause now, resume on unsuspend if autoPlay.
  paused = false,
  // v40: role for the global single-player guard — a "feed" video may
  // never play while a "main" player video exists in the DOM.
  role = "feed",
  // v40: restore position after the feed video remounts (it unmounts
  // completely while the main player is open).
  startAt = 0,
  muted = false,
  loop = false,
  className,
  onTimeUpdate,
  onEnded,
  onPlay,
  onPause,
  onError,
  onAutoplayMuted,
  videoRef,
}: {
  src: string;
  autoPlay?: boolean;
  paused?: boolean;
  role?: "feed" | "main";
  startAt?: number;
  muted?: boolean;
  loop?: boolean;
  className?: string;
  onTimeUpdate?: (current: number, duration: number) => void;
  onEnded?: () => void;
  onPlay?: () => void;
  onPause?: () => void;
  onError?: () => void;
  onAutoplayMuted?: () => void;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
}) {
  const innerRef = useRef<HTMLVideoElement | null>(null);
  const ref = videoRef ?? innerRef;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  // v40: every play attempt is generation-checked. A pause() that
  // interrupts a pending play() rejects it with AbortError — the old
  // code treated ANY rejection as autoplay-policy and retried play(),
  // resurrecting a video the parent had just suspended (even detached
  // from the DOM, where it could still make sound). Only a genuine
  // NotAllowedError (autoplay policy) may fall back to muted play,
  // and only while this player is neither paused nor unmounted.
  const aliveRef = useRef(true);
  const tryPlay = (video: HTMLVideoElement) => {
    if (!aliveRef.current || pausedRef.current) return;
    video.play().catch((err: unknown) => {
      const name = (err as { name?: string } | null)?.name;
      if (name !== "NotAllowedError") return;
      if (!aliveRef.current || pausedRef.current) return;
      if (!video.muted) {
        video.muted = true; onAutoplayMuted?.();
        if (aliveRef.current && !pausedRef.current) video.play().catch(() => {});
      }
    });
  };

  useEffect(() => {
    const video = ref.current;
    if (!video || !src) return;
    aliveRef.current = true;
    let hls: { destroy: () => void } | null = null;
    let cancelled = false;
    let recovered = false;
    // Pause when the tab/app is hidden (battery + data), resume only
    // if it was playing when hidden.
    let wasPlaying = false;
    const onVisibility = () => {
      if (document.hidden) { wasPlaying = !video.paused; video.pause(); }
      else if (wasPlaying && autoPlay && !pausedRef.current) tryPlay(video);
    };
    document.addEventListener("visibilitychange", onVisibility);
    if (src.includes(".m3u8")) {
      if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = src;
      } else {
        // Code-split: hls.js (~120KB) loads only when an HLS stream
        // actually plays, not with the first page.
        import("hls.js").then(({ default: Hls }) => {
          if (cancelled) return;
          if (!Hls.isSupported()) { onError?.(); return; }
          const inst = new Hls({
            maxBufferLength: 12, maxMaxBufferLength: 24,
            backBufferLength: 6, capLevelToPlayerSize: true,
          });
          hls = inst;
          inst.on(Hls.Events.ERROR, (_e, data) => {
            if (!data.fatal) return;
            // One silent recovery attempt before showing an error.
            if (!recovered && data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              recovered = true; inst.startLoad(); return;
            }
            if (!recovered && data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              recovered = true; inst.recoverMediaError(); return;
            }
            onError?.();
          });
          inst.loadSource(src);
          inst.attachMedia(video);
        }).catch(() => onError?.());
      }
    } else {
      video.src = src;
    }
    video.muted = muted; video.volume = 1;
    if (startAt > 1) {
      const seek = () => {
        if (Number.isFinite(video.duration) && startAt < video.duration - 2) {
          try { video.currentTime = startAt; } catch { /* not seekable yet */ }
        }
      };
      if (video.readyState >= 1) seek();
      else video.addEventListener("loadedmetadata", seek, { once: true });
    }
    if (autoPlay && !pausedRef.current) tryPlay(video);
    return () => {
      cancelled = true;
      aliveRef.current = false;
      // v39: explicit pause on unmount/slide change so audio can
      // never outlive the component (tab change, player close).
      video.pause();
      document.removeEventListener("visibilitychange", onVisibility);
      hls?.destroy();
      video.removeAttribute("src");
      video.load();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  useEffect(() => {
    const v = ref.current; if (!v) return;
    v.muted = muted; if (!muted) v.volume = 1;
  }, [muted]); // eslint-disable-line react-hooks/exhaustive-deps

  // v39: parent suspends this video (main series player opened over
  // the For You feed) -> pause immediately; unsuspend -> resume with
  // the same muted state, muted-autoplay fallback included.
  useEffect(() => {
    const v = ref.current; if (!v) return;
    if (paused) { v.pause(); return; }
    if (autoPlay) tryPlay(v);
  }, [paused]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <video
      ref={ref}
      data-pk-role={role}
      className={className}
      muted={muted}
      loop={loop}
      playsInline
      preload={autoPlay ? "auto" : "none"}
      onTimeUpdate={(e) => {
        const v = e.currentTarget;
        onTimeUpdate?.(v.currentTime, v.duration || 0);
      }}
      onEnded={onEnded}
      onPlay={onPlay}
      onPause={onPause}
      onError={onError}
    />
  );
}

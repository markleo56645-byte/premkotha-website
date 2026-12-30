"use client";
import { useEffect, useRef, useState } from "react";
import { AD_UNLOCK_SECONDS } from "@/lib/types";

/**
 * Rewarded ad (real ad-network integration).
 *
 * When NEXT_PUBLIC_ADSENSE_CLIENT (ca-pub-…) is set, this loads Google
 * AdSense and shows a real ad unit (NEXT_PUBLIC_ADSENSE_REWARDED_SLOT);
 * if the AdSense H5 Games Ads API (window.adBreak) is present it is used
 * for a true rewarded break. Earning starts after Google approves the
 * site/domain in AdSense — the code is ready either way.
 *
 * When no ad network is configured yet, a clearly-labelled fallback
 * countdown runs so unlock-by-ad still works during setup.
 */
declare global {
  interface Window {
    adsbygoogle?: unknown[];
    adBreak?: (opts: Record<string, unknown>) => void;
    adConfig?: (opts: Record<string, unknown>) => void;
  }
}

const CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;
const SLOT = process.env.NEXT_PUBLIC_ADSENSE_REWARDED_SLOT;

export const adsConfigured = !!CLIENT;

export default function RewardedAd(props: {
  watchingLabel: string;
  fallbackLabel: string;
  seconds?: number;
  onComplete: () => void;
  onDismiss?: () => void;
}) {
  const total = props.seconds ?? AD_UNLOCK_SECONDS;
  const [left, setLeft] = useState(total);
  const doneRef = useRef(false);
  const complete = () => {
    if (!doneRef.current) { doneRef.current = true; props.onComplete(); }
  };

  useEffect(() => {
    if (!CLIENT) return;
    // Load AdSense once.
    if (!document.querySelector('script[src*="adsbygoogle"]')) {
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}`;
      script.crossOrigin = "anonymous";
      document.head.appendChild(script);
    }
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* ad blocked */ }
    // True rewarded break via AdSense H5 Games Ads when available.
    if (window.adBreak) {
      window.adBreak({
        type: "reward",
        name: "premkotha-unlock",
        beforeReward: (showAdFn: () => void) => showAdFn(),
        adDismissed: () => { if (!doneRef.current) props.onDismiss?.(); },
        adViewed: () => complete(),
        adBreakDone: () => complete(),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (left <= 0) { complete(); return; }
    const t = window.setTimeout(() => setLeft(left - 1), 1000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left]);

  return (
    <div className="ad-box">
      <div>{props.watchingLabel}</div>
      {CLIENT && SLOT ? (
        <ins className="adsbygoogle" style={{ display: "block", minHeight: 250, marginTop: 12 }}
          data-ad-client={CLIENT} data-ad-slot={SLOT}
          data-ad-format="auto" data-full-width-responsive="true" />
      ) : (
        <div className="ad-fallback-note">{props.fallbackLabel}</div>
      )}
      <div className="count">{left}</div>
    </div>
  );
}

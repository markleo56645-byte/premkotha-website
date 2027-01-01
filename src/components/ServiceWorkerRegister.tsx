"use client";
import { useEffect } from "react";

/** Bump together with VERSION in public/sw.js on every layout-affecting deploy. */
const SW_VERSION = "41";

/**
 * Registers the PWA service worker (production only) and makes updates
 * apply immediately: no HTTP cache for the worker script, an update check
 * on load and whenever the tab becomes visible again, skip-waiting for a
 * newly installed worker, and one automatic reload when control changes
 * (only if a previous worker was controlling, so first install and
 * reload loops never happen).
 */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloading = false;
    const onControllerChange = () => {
      if (!hadController || reloading) return;
      // v40: reload at most once per SW version per tab session, so a
      // phone stuck on an old bundle picks the new one up immediately
      // but a reload loop is impossible.
      try {
        const key = `pk-sw-reloaded-${SW_VERSION}`;
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "1");
      } catch { /* storage unavailable: reloading flag still guards */ }
      reloading = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    let registration: ServiceWorkerRegistration | undefined;
    const checkForUpdate = () => registration?.update().catch(() => {});
    const onVisible = () => {
      if (document.visibilityState === "visible") checkForUpdate();
    };
    document.addEventListener("visibilitychange", onVisible);
    // v40: also check on focus/pageshow and once a minute while the
    // page stays open, so a deploy reaches an already-open phone tab
    // (the v39 fix may simply never have loaded on Mark's phone).
    window.addEventListener("focus", checkForUpdate);
    window.addEventListener("pageshow", checkForUpdate);
    const interval = window.setInterval(checkForUpdate, 60_000);

    navigator.serviceWorker
      .register(`/sw.js?v=${SW_VERSION}`, { updateViaCache: "none" })
      .then((reg) => {
        registration = reg;
        if (reg.waiting && hadController) {
          reg.waiting.postMessage({ type: "SKIP_WAITING" });
        }
        reg.addEventListener("updatefound", () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && hadController) {
              installing.postMessage({ type: "SKIP_WAITING" });
            }
          });
        });
        checkForUpdate();
      })
      .catch(() => {});

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", checkForUpdate);
      window.removeEventListener("pageshow", checkForUpdate);
      window.clearInterval(interval);
    };
  }, []);
  return null;
}

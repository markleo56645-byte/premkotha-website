"use client";
import { useEffect } from "react";

/** Bump together with VERSION in public/sw.js on every layout-affecting deploy. */
const SW_VERSION = "23";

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
    };
  }, []);
  return null;
}

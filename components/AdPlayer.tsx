"use client";

/**
 * Plays one rewarded video ad full screen with Google's IMA player (the standard VAST player).
 * IMA fires the advertiser's own tracking pixels (impression, quartiles, complete), so the
 * advertiser's ad server counts the view itself. Tokens are granted only when the ad finishes.
 */

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/* Minimal types for the parts of the IMA SDK we use. */
interface ImaAd {
  getDuration(): number;
}
interface ImaEvent {
  type: string;
  getAd?(): ImaAd | null;
  getAdsManager?(video: HTMLVideoElement): ImaAdsManager;
  getError?(): { getMessage(): string };
}
interface ImaAdsManager {
  addEventListener(type: string, fn: (e: ImaEvent) => void): void;
  init(w: number, h: number, mode: string): void;
  start(): void;
  destroy(): void;
  resize(w: number, h: number, mode: string): void;
}
interface ImaNs {
  AdDisplayContainer: new (el: HTMLElement, video: HTMLVideoElement) => { initialize(): void; destroy(): void };
  AdsLoader: new (c: unknown) => {
    addEventListener(type: string, fn: (e: ImaEvent) => void, capture?: boolean): void;
    requestAds(r: unknown): void;
    destroy(): void;
  };
  AdsRequest: new () => Record<string, unknown>;
  AdsManagerLoadedEvent: { Type: { ADS_MANAGER_LOADED: string } };
  AdErrorEvent: { Type: { AD_ERROR: string } };
  AdEvent: { Type: Record<"STARTED" | "COMPLETE" | "SKIPPED" | "ALL_ADS_COMPLETED" | "USER_CLOSE", string> };
  ViewMode: { NORMAL: string; FULLSCREEN: string };
}
declare global {
  interface Window {
    google?: { ima?: ImaNs };
  }
}

let sdkPromise: Promise<ImaNs> | null = null;
function loadIma(): Promise<ImaNs> {
  if (window.google?.ima) return Promise.resolve(window.google.ima);
  sdkPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://imasdk.googleapis.com/js/sdkloader/ima3.js";
    s.async = true;
    s.onload = () => (window.google?.ima ? resolve(window.google.ima) : reject(new Error("no ima")));
    s.onerror = () => {
      sdkPromise = null;
      reject(new Error("blocked"));
    };
    document.head.appendChild(s);
  });
  return sdkPromise;
}

async function call(body: Record<string, unknown>) {
  const { data } = await createClient().auth.getSession();
  const res = await fetch("/api/ads", {
    method: "POST",
    headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, json: json as Record<string, unknown> };
}

export default function AdPlayer({ onDone, onClose }: { onDone: (msg: string, balance: number | null) => void; onClose: (msg?: string) => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState("Loading the ad…");
  const [test, setTest] = useState(false);
  /** Phones only allow sound and video after a tap, so the ad starts from a "Play" tap. */
  const playRef = useRef<(() => void) | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let finished = false;
    let viewId = "";
    let duration = 0;
    let manager: ImaAdsManager | null = null;
    let loader: { destroy(): void } | null = null;
    let display: { destroy(): void } | null = null;

    const giveUp = (msg: string) => {
      if (finished) return;
      finished = true;
      if (viewId) void call({ op: "abandon", viewId });
      onClose(msg);
    };

    (async () => {
      const start = await call({ op: "start" });
      if (!start.ok) return giveUp(String(start.json.error ?? "Could not start an ad."));
      viewId = String(start.json.viewId);
      setTest(Boolean(start.json.test));
      let ima: ImaNs;
      try {
        ima = await loadIma();
      } catch {
        return giveUp("The ad player could not load. If you use an ad blocker, pause it for PocketQuest to watch ads for tokens.");
      }
      const box = boxRef.current;
      const video = videoRef.current;
      if (!box || !video || finished) return;
      const dc = new ima.AdDisplayContainer(box, video);
      display = dc;
      const al = new ima.AdsLoader(dc);
      loader = al;
      al.addEventListener(ima.AdErrorEvent.Type.AD_ERROR, () => giveUp("No ad is available right now. Please try again later."), false);
      al.addEventListener(
        ima.AdsManagerLoadedEvent.Type.ADS_MANAGER_LOADED,
        (e) => {
          const m = e.getAdsManager!(video);
          manager = m;
          m.addEventListener(ima.AdErrorEvent.Type.AD_ERROR, () => giveUp("The ad stopped with an error. No tokens this time."));
          m.addEventListener(ima.AdEvent.Type.STARTED, (ev) => {
            duration = ev.getAd?.()?.getDuration() ?? 0;
            setStatus("");
          });
          m.addEventListener(ima.AdEvent.Type.SKIPPED, () => giveUp("The ad was skipped, so no tokens this time."));
          m.addEventListener(ima.AdEvent.Type.USER_CLOSE, () => giveUp("The ad was closed early, so no tokens this time."));
          m.addEventListener(ima.AdEvent.Type.COMPLETE, async () => {
            if (finished) return;
            finished = true;
            setStatus("Adding your tokens…");
            const done = await call({ op: "complete", viewId, duration });
            if (done.ok) onDone(`+${done.json.tokens} tokens. Thanks for watching!`, typeof done.json.balance === "number" ? done.json.balance : null);
            else onClose(String(done.json.error ?? "That ad did not count."));
          });
          try {
            m.init(box.clientWidth, box.clientHeight, ima.ViewMode.NORMAL);
            m.start();
          } catch {
            giveUp("The ad could not play. Please try again.");
          }
        },
        false,
      );
      const req = new ima.AdsRequest();
      req.adTagUrl = String(start.json.tagUrl);
      req.linearAdSlotWidth = box.clientWidth;
      req.linearAdSlotHeight = box.clientHeight;
      req.nonLinearAdSlotWidth = box.clientWidth;
      req.nonLinearAdSlotHeight = Math.round(box.clientHeight / 3);
      playRef.current = () => {
        dc.initialize();
        al.requestAds(req);
        setStatus("Loading the ad…");
      };
      setStatus("");
      setReady(true);
    })();

    const resize = () => {
      const b = boxRef.current;
      const g = window.google?.ima;
      if (manager && b && g) manager.resize(b.clientWidth, b.clientHeight, g.ViewMode.NORMAL);
    };
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      if (!finished && viewId) void call({ op: "abandon", viewId });
      finished = true;
      manager?.destroy();
      loader?.destroy();
      display?.destroy();
    };
    // Runs once per ad.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black">
      <div className="flex items-center justify-between p-3 text-xs text-neutral-400">
        <span>{test ? "Test ad (no advertiser billed)" : "Advertisement"} · watch to the end for tokens</span>
        <button type="button" onClick={() => onClose("Ad closed, so no tokens this time.")} className="rounded-lg border border-neutral-700 px-3 py-1 text-neutral-300">
          Close
        </button>
      </div>
      <div ref={boxRef} className="relative flex-1">
        <video ref={videoRef} className="absolute inset-0 h-full w-full" playsInline muted={false} />
        {status && <p className="absolute inset-0 flex items-center justify-center text-sm text-neutral-300">{status}</p>}
        {ready && playRef.current && (
          <button
            type="button"
            onClick={() => {
              const play = playRef.current;
              playRef.current = null;
              setReady(false);
              play?.();
            }}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-amber-400 px-8 py-4 text-lg font-bold text-neutral-950"
          >
            Play the ad
          </button>
        )}
      </div>
    </div>
  );
}

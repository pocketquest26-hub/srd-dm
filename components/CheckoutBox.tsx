"use client";

import { useEffect, useRef, useState } from "react";
import { loadStripe, type Stripe } from "@stripe/stripe-js";

const KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";

/** True when the payment box can open on our own page. Without the key, players are sent to Stripe's page instead. */
export const canEmbedCheckout = KEY.startsWith("pk_");

let stripePromise: Promise<Stripe | null> | null = null;

/** Stripe's payment form, shown in a box on top of the page. Card details go straight to Stripe and never touch our server. */
export default function CheckoutBox({ clientSecret, title, onComplete, onClose }: { clientSecret: string; title: string; onComplete: () => void; onClose: () => void }) {
  const holder = useRef<HTMLDivElement>(null);
  const done = useRef(onComplete);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    done.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    let closed = false;
    let destroy: (() => void) | null = null;
    void (async () => {
      try {
        stripePromise ??= loadStripe(KEY);
        const stripe = await stripePromise;
        if (closed) return;
        if (!stripe) throw new Error("Stripe did not load.");
        const page = await stripe.createEmbeddedCheckoutPage({ clientSecret, onComplete: () => done.current() });
        if (closed || !holder.current) {
          page.destroy();
          return;
        }
        destroy = () => page.destroy();
        page.mount(holder.current);
        setLoading(false);
      } catch {
        stripePromise = null;
        if (!closed) setFailed(true);
      }
    })();
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      closed = true;
      destroy?.();
      document.body.style.overflow = before;
    };
  }, [clientSecret]);

  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 overflow-y-auto bg-black/80 p-3">
      <div className="mx-auto my-4 max-w-lg overflow-hidden rounded-2xl border border-amber-500/50 bg-neutral-900">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <h2 className="text-base font-bold text-amber-100">{title}</h2>
          <button type="button" onClick={onClose} className="rounded-lg border border-neutral-600 px-3 py-1.5 text-sm font-semibold text-neutral-200">
            Cancel
          </button>
        </div>
        {failed ? (
          <p className="px-4 pb-5 text-sm text-red-200">The payment form could not open. You were not charged. Close this box and try again.</p>
        ) : (
          <>
            {loading && <p className="px-4 pb-5 text-sm text-neutral-400">Opening secure payment...</p>}
            <div ref={holder} className="bg-white" />
          </>
        )}
      </div>
    </div>
  );
}

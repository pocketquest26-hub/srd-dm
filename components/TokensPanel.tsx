"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import CheckoutBox, { canEmbedCheckout } from "@/components/CheckoutBox";
import { createClient } from "@/lib/supabase/client";
import { DRAGON_ADDON, DRAGON_ALONE, PACKS, PLACEHOLDER_TOKENS, PLANS, LOW_TOKENS, dollars, planSaving, FIRST_PURCHASE_BONUS_PERCENT, firstPackBonusFor, DRAGON_TRIAL_DAYS, trialLeft, trialRunning, REFERRAL_TOKENS, type TokenInfo } from "@/lib/tokens";

function Soon() {
  return <span className="shrink-0 rounded-full border border-neutral-600 px-2 py-0.5 text-xs text-neutral-400">Coming soon</span>;
}

const card = "mb-5 rounded-xl border border-neutral-800 bg-neutral-900 p-4";
const buy = "rounded-xl bg-amber-400 px-3 py-3 text-sm font-bold text-neutral-950 disabled:opacity-40";

export default function TokensPanel() {
  const [info, setInfo] = useState<TokenInfo | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The price of adding Dragon Access to the current plan, shown before the player confirms. */
  const [quote, setQuote] = useState<{ dueToday: number; date: number; endsAt: number | null } | null>(null);

  /** The payment box for a token pack, while it is open. */
  const [box, setBox] = useState<{ clientSecret: string; sessionId: string; title: string } | null>(null);

  const authed = useCallback(async (path: string, init?: RequestInit) => {
    const { data } = await createClient().auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error("signed-out");
    return fetch(path, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(init?.headers ?? {}) } });
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await authed("/api/tokens");
      if (res.ok) setInfo((await res.json()) as TokenInfo);
    } catch {
      setSignedOut(true);
    }
  }, [authed]);

  /** Checks a finished payment and adds what was bought. */
  const confirmPayment = useCallback(
    async (sessionId: string) => {
      const waiting = "Your payment is being processed. Your tokens will appear here in a minute. Reload this page to check.";
      try {
        const res = await authed("/api/stripe/confirm", { method: "POST", body: JSON.stringify({ session_id: sessionId }) });
        const data = (await res.json()) as { ok?: boolean; message?: string; error?: string; info?: TokenInfo };
        if (data.info) setInfo(data.info);
        setMessage(data.ok ? `Thank you! ${data.message ?? ""}` : waiting);
      } catch {
        setMessage(waiting);
      }
    },
    [authed],
  );

  useEffect(() => {
    void (async () => {
      const params = new URLSearchParams(window.location.search);
      const sessionId = params.get("session_id");
      if (params.get("paid") === "1" && sessionId) {
        await confirmPayment(sessionId);
        window.history.replaceState(null, "", "/tokens");
      } else if (params.get("canceled") === "1") {
        setMessage("Checkout canceled. You were not charged.");
        window.history.replaceState(null, "", "/tokens");
      }
      await load();
    })();
  }, [confirmPayment, load]);

  async function checkout(key: string, withDragon = false) {
    setBusy(true);
    setError(null);
    try {
      const res = await authed("/api/stripe/checkout", { method: "POST", body: JSON.stringify({ key, addDragon: withDragon, embedded: canEmbedCheckout }) });
      const data = (await res.json()) as { url?: string; clientSecret?: string; sessionId?: string; error?: string };
      const pack = PACKS.find((p) => p.key === key);
      if (res.ok && pack && data.clientSecret && data.sessionId) {
        setMessage(null);
        setBox({ clientSecret: data.clientSecret, sessionId: data.sessionId, title: `Buy ${(pack.tokens + (showBonus ? firstPackBonusFor(pack.tokens) : 0)).toLocaleString("en-US")} tokens` });
        setBusy(false);
        return;
      }
      if (!res.ok || !data.url) throw new Error(data.error ?? "Could not start checkout.");
      window.location.href = data.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start checkout.");
      setBusy(false);
    }
  }

  async function startTrial() {
    setBusy(true);
    setError(null);
    try {
      const res = await authed("/api/dragon-trial", { method: "POST" });
      const data = (await res.json()) as { error?: string; info?: TokenInfo };
      if (!res.ok) throw new Error(data.error ?? "Could not start your free trial.");
      if (data.info) setInfo(data.info);
      setMessage(`Your ${DRAGON_TRIAL_DAYS}-day dragon trial has started! No card needed, and it ends by itself.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start your free trial.");
    } finally {
      window.scrollTo({ top: 0, behavior: "smooth" });
      setBusy(false);
    }
  }

  async function addDragon(confirm: boolean) {
    setBusy(true);
    setError(null);
    try {
      const res = await authed("/api/stripe/add-dragon", { method: "POST", body: JSON.stringify(confirm ? { confirm: true, date: quote?.date } : {}) });
      const data = (await res.json()) as { error?: string; info?: TokenInfo; dueToday?: number; date?: number; endsAt?: number | null };
      if (!res.ok) throw new Error(data.error ?? "Could not add Dragon Access.");
      if (confirm) {
        setQuote(null);
        if (data.info) setInfo(data.info);
        setMessage("Dragon Access was added to your plan. You can now create and play dragon characters.");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        setQuote({ dueToday: data.dueToday ?? 0, date: data.date ?? 0, endsAt: data.endsAt ?? null });
      }
    } catch (e) {
      setQuote(null);
      setError(e instanceof Error ? e.message : "Could not add Dragon Access.");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setBusy(false);
    }
  }

  /** The payment box says the payment went through. */
  async function boxDone() {
    if (!box) return;
    const { sessionId } = box;
    setBox(null);
    setMessage("Payment received. Adding your tokens...");
    window.scrollTo({ top: 0, behavior: "smooth" });
    await confirmPayment(sessionId);
  }

  async function manage() {
    setBusy(true);
    setError(null);
    try {
      const res = await authed("/api/stripe/portal", { method: "POST" });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error ?? "Could not open the subscription page.");
      window.location.href = data.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open the subscription page.");
      setBusy(false);
    }
  }

  async function share() {
    if (!info?.referralCode) return;
    const url = `${window.location.origin}/?ref=${info.referralCode}`;
    const text = `Try PocketQuest, a solo 5E-compatible fantasy RPG with an AI Dungeon Master. Join through my link and we both get ${REFERRAL_TOKENS} free tokens.`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "PocketQuest", text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text} ${url}`);
      setMessage("Your share message and link were copied. Paste it anywhere you like.");
    } catch {
      /* the player closed the share menu */
    }
  }

  const live = info?.enforced && info.payments;
  /** Only true when the server says tokens are switched off, not while the page loads or for visitors who are not signed in. */
  const off = Boolean(info && !live);
  const subscribed = info?.subscriptionStatus === "active";
  const showBonus = Boolean(live && info?.firstPackBonus);
  const onTrial = Boolean(live && !info?.dragonActive && trialRunning(info?.dragonTrialUntil));
  const trialEnded = Boolean(live && info?.dragonTrialUntil && !info.dragonActive && !onTrial);
  const offerTrial = Boolean(!off && !info?.dragonActive && (!info || info.guest || info.dragonTrialAvailable));
  const canAddDragon = Boolean(live && subscribed && !info?.dragonActive);
  const lowBalance = Boolean(info?.enforced && !info.isOwner && info.balance < LOW_TOKENS);

  return (
    <main className="mx-auto min-h-screen max-w-xl bg-neutral-950 px-5 py-8 text-neutral-200">
      <Link href="/" className="text-xs text-neutral-500 underline">
        Back to PocketQuest
      </Link>
      <h1 className="mb-1 mt-4 text-3xl font-bold text-amber-100">Tokens</h1>
      <p className="mb-5 text-sm leading-relaxed text-neutral-300">
        {!off
          ? "Tokens pay for the Dungeon Master's turns. Tokens never expire."
          : "Tokens pay for the Dungeon Master's turns. This page is a preview: none of the options below work yet, and the balance is a placeholder."}
      </p>

      {message && <p className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-200">{message}</p>}
      {error && <p className="mb-4 rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
      {signedOut && (
        <p className="mb-4 rounded-xl border border-neutral-700 bg-neutral-900 p-3 text-sm text-neutral-300">
          <Link href="/" className="font-semibold text-amber-200 underline">
            Log in or create an account on the home page
          </Link>{" "}
          to see your balance and buy tokens.
        </p>
      )}

      <section className={card}>
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-200">Your tokens</p>
        <p className={`mt-1 text-3xl font-bold ${lowBalance ? "text-red-400" : "text-amber-100"}`}>{info ? (live ? info.balance.toLocaleString("en-US") : PLACEHOLDER_TOKENS) : "–"}</p>
        {lowBalance && <p className="mt-1 text-sm font-semibold text-red-300">You are running low on tokens.</p>}
        {live && info?.isOwner && <p className="mt-1 text-xs text-neutral-400">Free play is on for your account.</p>}
        {live && subscribed && (
          <p className="mt-2 text-sm text-neutral-300">
            Monthly plan active{info?.planTokens ? `: ${info.planTokens.toLocaleString("en-US")} tokens each month` : ""}.
            {info?.dragonActive ? " Dragon Access is on." : ""}
          </p>
        )}
      </section>

      {/* Order on this page: ads, sharing for tokens, Dragon Access alone, Dragon Access with tokens, token plans, then token packs. */}
      <section className={card}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-amber-100">Watch an ad, get free tokens</h2>
          <Soon />
        </div>
        <p className="mt-2 text-sm text-neutral-400">Short ads you can watch for free tokens will appear here.</p>
        <p className="mt-2 text-xs text-neutral-500">
          Ad disclosure: watching is always optional. Ads come from third-party ad companies, which may collect device information such as
          your IP address and advertising ID. See the{" "}
          <Link href="/privacy" className="underline">
            Privacy Policy
          </Link>
          .
        </p>
        <button type="button" disabled className="mt-3 w-full rounded-xl border border-neutral-700 px-4 py-3 text-sm font-semibold text-neutral-500">
          Watch an ad
        </button>
      </section>

      {info?.enforced && !info.guest && info.referralCode && (
        <section className={card}>
          <h2 className="text-lg font-semibold text-amber-100">Share for tokens</h2>
          <p className="mt-2 text-sm text-neutral-400">
            When a friend joins through your link, makes an account, and plays their first turn, you each get {REFERRAL_TOKENS} free tokens.
            There is no limit on how many friends you can share with. Friends who signed up before do not count.
          </p>
          <p className="mt-2 text-xs text-neutral-500">
            Friends joined so far: {info.referralCount}
          </p>
          <button type="button" onClick={share} className={`${buy} mt-3 w-full`}>
            Share PocketQuest
          </button>
        </section>
      )}

      {offerTrial && (
        <section className="mb-5 rounded-xl border-2 border-emerald-400 bg-emerald-500/10 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-300">{DRAGON_TRIAL_DAYS}-day free trial, no card needed</p>
          <h2 className="mt-1 text-xl font-bold text-amber-100">Play a dragon free for {DRAGON_TRIAL_DAYS} days</h2>
          <p className="mt-2 text-sm text-neutral-300">
            Create a dragon and play it for a week. Turns use tokens as usual. When the trial ends you are not charged, and your dragon stays saved for when you want it back. One trial per player.
          </p>
          {info && !info.guest ? (
            <button type="button" disabled={busy} onClick={startTrial} className={`${buy} mt-3 w-full`}>
              {busy ? "One moment..." : "Start my free trial"}
            </button>
          ) : (
            <p className="mt-3 text-sm font-semibold text-amber-200">
              <Link href="/" className="underline">
                {info ? "Save your account on the home page" : "Create an account on the home page"}
              </Link>{" "}
              with an email to start your trial.
            </p>
          )}
        </section>
      )}

      {onTrial && info?.dragonTrialUntil && (
        <section className="mb-5 rounded-xl border-2 border-emerald-400 bg-emerald-500/10 p-4">
          <h2 className="text-xl font-bold text-amber-100">Your dragon trial: {trialLeft(info.dragonTrialUntil)} left</h2>
          <p className="mt-2 text-sm text-neutral-300">
            It ends by itself on {new Date(info.dragonTrialUntil).toLocaleString("en-US", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}. You will not be charged. To keep playing your dragon after that, get Dragon Access below.
          </p>
          <Link href="/create?kind=dragon" className={`${buy} mt-3 block w-full text-center`}>
            Create a dragon
          </Link>
        </section>
      )}

      {trialEnded && (
        <p className="mb-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-100">Your free dragon trial has ended. Your dragon is safe and saved. Get Dragon Access to keep playing it.</p>
      )}

      {canAddDragon ? (
        <section className="mb-5 rounded-xl border-2 border-amber-400 bg-amber-500/10 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-300">Subscriber price</p>
          <h2 className="mt-1 text-xl font-bold text-amber-100">Add Dragon Access for only {DRAGON_ADDON.price} a month</h2>
          <p className="mt-2 text-sm text-neutral-300">
            You already have a monthly plan, so you can add dragon characters to it for {DRAGON_ADDON.price} instead of {DRAGON_ALONE.price}.
          </p>
          {quote ? (
            <div className="mt-3 rounded-xl border border-amber-500/40 bg-neutral-950 p-3">
              <p className="text-sm text-neutral-200">
                <span className="font-bold text-amber-100">{dollars(quote.dueToday)} today</span> for the rest of this billing month, charged to the card on your plan.
                {quote.endsAt
                  ? ` Your plan is set to end on ${new Date(quote.endsAt * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}, and Dragon Access ends with it.`
                  : ` After that, ${DRAGON_ADDON.price} a month plus any tax is added to your plan on each renewal day until you cancel.`}
              </p>
              <div className="mt-3 flex gap-2">
                <button type="button" disabled={busy} onClick={() => addDragon(true)} className={`${buy} flex-1`}>
                  {busy ? "Adding..." : `Confirm and pay ${dollars(quote.dueToday)}`}
                </button>
                <button type="button" disabled={busy} onClick={() => setQuote(null)} className="rounded-xl border border-neutral-600 px-4 py-3 text-sm font-semibold text-neutral-200 disabled:opacity-40">
                  Not now
                </button>
              </div>
            </div>
          ) : (
            <button type="button" disabled={busy} onClick={() => addDragon(false)} className={`${buy} mt-3 w-full`}>
              {busy ? "One moment..." : `Add to my subscription, ${DRAGON_ADDON.price}/mo`}
            </button>
          )}
        </section>
      ) : (
        <section className={card}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-amber-100">Dragon Access</h2>
            {off && <Soon />}
          </div>
          {live && info?.dragonActive ? (
            <p className="mt-2 text-sm text-neutral-300">Dragon Access is on. You can create and play dragon characters.</p>
          ) : (
            <p className="mt-2 text-sm text-neutral-400">
              Create and play dragon characters. On its own, with no tokens: {DRAGON_ALONE.price} a month. It costs less when you add it to a token plan below.
            </p>
          )}
          {!subscribed && !info?.dragonActive && (
            <button type="button" disabled={!live || busy || info?.guest} onClick={() => checkout(DRAGON_ALONE.key)} className={`${buy} mt-3 w-full`}>
              Get Dragon Access only, {DRAGON_ALONE.price}/mo
            </button>
          )}
        </section>
      )}

      {/* Players with free Dragon Access are not offered plans that charge for it. */}
      {(subscribed || !info?.dragonActive) && (
        <section className={card}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-amber-100">{subscribed ? "Your subscription" : "Dragon Access plus tokens"}</h2>
            {off && <Soon />}
          </div>
          {subscribed ? (
            <>
              <p className="mt-2 text-sm text-neutral-400">You have a monthly plan. Cancel or change it any time before your renewal day.</p>
              <button type="button" disabled={busy} onClick={manage} className={`${buy} mt-3 w-full`}>
                Manage subscription
              </button>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm text-neutral-400">A monthly token plan with Dragon Access included. It renews on the same day each month. Cancel before your renewal day to avoid the next charge.</p>
              <div className="mt-3 space-y-2">
                {PLANS.map((p) => {
                  const v = planSaving(p, true);
                  return (
                    <div key={p.key} className="flex items-center justify-between gap-3 rounded-xl border border-neutral-700 px-3 py-3 text-sm">
                      <span className="min-w-0">
                        <span className="block font-semibold text-neutral-100">{p.tokens.toLocaleString("en-US")} tokens a month + {DRAGON_ADDON.price} Dragon Access</span>
                        <span className="block text-amber-100">{dollars(v.price)}/mo total</span>
                        <span className="block text-xs text-emerald-300">
                          Saves {dollars(v.saved)} ({v.percent}%) a month vs buying {p.tokens.toLocaleString("en-US")} tokens and Dragon Access alone
                        </span>
                      </span>
                      <button type="button" disabled={!live || busy || info?.guest} onClick={() => checkout(p.key, true)} className={`${buy} shrink-0`}>
                        Subscribe
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {!subscribed && (
        <section className={card}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-amber-100">Token subscriptions</h2>
            {off && <Soon />}
          </div>
          <p className="mt-2 text-sm text-neutral-400">Monthly plans give you tokens every month. It renews on the same day each month. Cancel before your renewal day to avoid the next charge.</p>
          <div className="mt-3 space-y-2">
            {PLANS.map((p) => {
              const v = planSaving(p, false);
              return (
                <div key={p.key} className="flex items-center justify-between gap-3 rounded-xl border border-neutral-700 px-3 py-3 text-sm">
                  <span className="min-w-0">
                    <span className="block font-semibold text-neutral-100">{p.tokens.toLocaleString("en-US")} tokens a month</span>
                    <span className="block text-amber-100">{p.price}/mo</span>
                    <span className="block text-xs text-emerald-300">
                      Saves {dollars(v.saved)} ({v.percent}%) a month vs buying {p.tokens.toLocaleString("en-US")} tokens
                    </span>
                  </span>
                  <button type="button" disabled={!live || busy || info?.guest} onClick={() => checkout(p.key)} className={`${buy} shrink-0`}>
                    Subscribe
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className={card}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-amber-100">Buy tokens</h2>
          {off && <Soon />}
        </div>
        <p className="mt-2 text-sm text-neutral-400">One-time token packs. No subscription needed.{showBonus ? ` Your first pack comes with ${FIRST_PURCHASE_BONUS_PERCENT}% bonus tokens.` : ""}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {PACKS.map((p) => (
            <button key={p.key} type="button" disabled={!live || busy || info?.guest} onClick={() => checkout(p.key)} className="rounded-xl border border-neutral-600 px-2 py-3 text-sm font-semibold text-neutral-100 hover:border-amber-400 disabled:opacity-40">
              {showBonus ? (
                <span className="block text-base">
                  <s className="font-normal text-neutral-500">{p.tokens.toLocaleString("en-US")}</s>{" "}
                  <span className="text-emerald-300">{(p.tokens + firstPackBonusFor(p.tokens)).toLocaleString("en-US")} tokens</span>
                </span>
              ) : (
                <span className="block text-base">{p.tokens.toLocaleString("en-US")} tokens</span>
              )}
              <span className="text-amber-200">{p.price}</span>
            </button>
          ))}
        </div>
        {live && info?.guest && (
          <p className="mt-3 text-xs text-amber-200">
            You are playing as a guest. Choose Save your account on the home page to make an account, then you can buy tokens.
          </p>
        )}
      </section>


      <p className="mb-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-100">
        You must be 18 or older to buy tokens or a subscription, or have a parent or guardian&apos;s permission to buy.
      </p>

      {box && <CheckoutBox key={box.sessionId} clientSecret={box.clientSecret} title={box.title} onComplete={boxDone} onClose={() => setBox(null)} />}

      <p className="text-xs text-neutral-500">
        See the{" "}
        <Link href="/terms" className="underline">
          User Agreement
        </Link>{" "}
        for token and subscription terms.
      </p>
    </main>
  );
}

"use client";

import { grantCampaignGear } from "@/lib/class-gear";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { LOW_TOKENS, PLACEHOLDER_TOKENS, trialLeft, trialRunning, type TokenInfo } from "@/lib/tokens";
import { categoryOf } from "@/lib/item-info";
import { useParams } from "next/navigation";
import GuestSavePrompt, { guestPromptSeen } from "@/components/GuestSavePrompt";
import { createClient } from "@/lib/supabase/client";
import { stripCostLine } from "@/lib/cost";
import LevelUpModal from "@/components/LevelUpModal";
import DragonGrowthModal from "@/components/DragonGrowthModal";
import HybridTraitModal from "@/components/HybridTraitModal";
import { isHybridSheet, traitPoints } from "@/lib/hybrid-growth";
import { AGES as DRAGON_AGES, COLORS as DRAGON_COLORS, nextStep as dragonNextStep, perkPointsLeft, ageUpCheck } from "@/lib/dragon";
import SpellPrepModal from "@/components/SpellPrepModal";
import MagicInitiateModal from "@/components/MagicInitiateModal";
import CompanionClassChoice from "@/components/CompanionClassChoice";
import { pendingMiFeats } from "@/lib/magic-initiate";
import PartyMasteryModal from "@/components/PartyMasteryModal";
import { masteryWaiting } from "@/lib/weapon-mastery";
import CompanionLevelUps from "@/components/CompanionLevelUps";
import InventoryModal from "@/components/InventoryModal";
import { looseCount } from "@/lib/domain";
import { recordText } from "@/lib/world";
import { colorSegments, rarityOf, rarityTextClass } from "@/lib/item-info";
import SheetModal from "@/components/SheetModal";
import PortraitChoice from "@/components/PortraitChoice";
import { portraitHash } from "@/lib/portrait";
import Spellbook from "@/components/Spellbook";
import Abilities from "@/components/Abilities";
import { partyLoad } from "@/lib/encumbrance";
import { canLevelUp, describeClassLevels, getClassLevels, xpForLevel } from "@/lib/leveling";
import type { Campaign, CampaignMessage, NoteEntry } from "@/lib/campaign";
import { formatClock, getClock } from "@/lib/world-clock";
import { errText, CONNECTION_DROPPED } from "@/lib/error-text";

type Tab = "adventure" | "spellbook" | "notes";

const TABS: { id: Tab; label: string }[] = [
  { id: "adventure", label: "Adventure" },
  { id: "spellbook", label: "Spells/Abilities" },
  { id: "notes", label: "Notes" },
];

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">{title}</h3>
      {children}
    </section>
  );
}

function NoteList({ title, empty, entries }: { title: string; empty: string; entries: NoteEntry[] }) {
  return (
    <Panel title={title}>
      {entries.length === 0 ? (
        <p className="text-sm text-neutral-500">{empty}</p>
      ) : (
        <ul className="space-y-2 text-sm text-neutral-300">
          {entries.map((e, i) => (
            <li key={`${e.title}-${i}`}>
              <span className="font-medium text-neutral-100">{e.title}</span>
              {e.details ? `: ${e.details}` : ""}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Rolls are written into the narration in the same text as everything else, so only the markers are removed. */
function renderNarration(text: string): ReactNode {
  return text.replace(/[\u27E6\u27E7]/g, "");
}

function DmBubble({ message, showCost }: { message: CampaignMessage; showCost: boolean }) {
  // Rolls the DM did not place inside the story are shown first, in the same plain text.
  const extra = message.rolls.map((r) => r.replace(/[\u27E6\u27E7]/g, "")).join("\n");
  return (
    <div>
      <div className="whitespace-pre-wrap rounded-2xl bg-neutral-800 p-4 text-sm leading-relaxed">
        {extra ? `${extra}\n\n` : ""}
        {renderNarration(showCost ? message.content : stripCostLine(message.content))}
        {!showCost && message.content.endsWith("Mistake fixed: no token used") && (
          <p className="mt-2 text-xs text-emerald-300">Mistake fixed: no tokens used for this turn.</p>
        )}
      </div>
    </div>
  );
}

export default function AdventurePage() {
  const { id } = useParams<{ id: string }>();
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  // A repainted portrait for a changed look, waiting for the player to keep it or the old one.
  const [lookPending, setLookPending] = useState<string | null>(null);
  const [lookBusy, setLookBusy] = useState(false);
  const [lookMsg, setLookMsg] = useState<string | null>(null);
  const [messages, setMessages] = useState<CampaignMessage[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  // The turn counter and cost line are shown only on the game owner's own account.
  const [isOwner, setIsOwner] = useState(false);
  const [tokenInfo, setTokenInfo] = useState<TokenInfo | null>(null);
  /** A guest came back to a character that lives only in this browser: offer to save it. */
  const [guestPrompt, setGuestPrompt] = useState(false);
  const [trialHidden, setTrialHidden] = useState(false);

  // The token balance shown above the Send button (only real when tokens are switched on).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { data } = await createClient().auth.getSession();
        const token = data.session?.access_token;
        if (!token) return;
        const who = data.session?.user;
        if (!cancelled && who && (who.is_anonymous || !who.email) && !guestPromptSeen()) setGuestPrompt(true);
        const res = await fetch("/api/tokens", { headers: { Authorization: `Bearer ${token}` } });
        if (res.ok && !cancelled) setTokenInfo((await res.json()) as TokenInfo);
      } catch {
        /* the placeholder chip stays */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { data } = await createClient().auth.getUser();
        const email = (data.user?.email ?? "").trim().toLowerCase();
        if (!cancelled) setIsOwner(email === "katieandjoshellis@gmail.com");
      } catch {
        /* hidden unless the owner's email is confirmed */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  const [tab, setTab] = useState<Tab>("adventure");
  const [noteFilter, setNoteFilter] = useState<"all" | "quests" | "people" | "places" | "groups" | "items" | "events">("all");
  const [showSheet, setShowSheet] = useState(false);
  const [showLevelUp, setShowLevelUp] = useState(false);
  const [showGrowth, setShowGrowth] = useState(false);
  const [showTraits, setShowTraits] = useState(false);
  const [showLevelPrompt, setShowLevelPrompt] = useState(false);
  const [laterAtLevel, setLaterAtLevel] = useState<number | null>(null);
  const [showInventory, setShowInventory] = useState(false);
  const [showCompanionLevels, setShowCompanionLevels] = useState(false);
  const [abandonId, setAbandonId] = useState<string | null>(null);
  const [questMsg, setQuestMsg] = useState<string | null>(null);
  const [levelingCompanion, setLevelingCompanion] = useState<string | null>(null);
  const [showPrep, setShowPrep] = useState(false);
  const [showMi, setShowMi] = useState(true);
  const [showClassChoice, setShowClassChoice] = useState(true);
  const [showMastery, setShowMastery] = useState(false);
  const spentUsesRef = useRef<string[]>([]);
  const masteryAsked = useRef<string | null>(null);
  const [input, setInput] = useState("");
  const mirrorRef = useRef<HTMLDivElement | null>(null);

  // Pop a clear "you can level up" card over the story as soon as the XP is there (no rest is needed in the 2024 rules).
  // "Later" hides it for this level only; the Level Up! button in the header always stays.
  useEffect(() => {
    if (!campaign || showLevelUp || levelingCompanion) return;
    const level = campaign.character_sheet.level;
    if (canLevelUp(campaign.character_sheet) && laterAtLevel !== level) setShowLevelPrompt(true);
    else setShowLevelPrompt(false);
  }, [campaign, showLevelUp, levelingCompanion, laterAtLevel]);
  // Weapon Mastery: open the picker when a choice is waiting (new character, level gained, or a Long Rest just finished)
  useEffect(() => {
    if (!campaign || showLevelUp || levelingCompanion) return;
    const waiting = masteryWaiting(campaign);
    if (!waiting) masteryAsked.current = null;
    if (waiting && masteryAsked.current !== waiting) {
      masteryAsked.current = waiting;
      setShowMastery(true);
    }
  }, [campaign, showLevelUp, levelingCompanion]);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false); // set at once, so a fast double tap on Send cannot start two turns
  const [redoOpen, setRedoOpen] = useState(false);
  const [redoReason, setRedoReason] = useState("");
  const [redoError, setRedoError] = useState<string | null>(null);
  const [openingLoading, setOpeningLoading] = useState(false);
  const openingStarted = useRef(false);
  // Scrolling up to the top of a long adventure loads earlier messages
  const storyRef = useRef<HTMLElement | null>(null);
  const olderLoading = useRef(false);
  const [noMoreOlder, setNoMoreOlder] = useState(false);
  const restoreScroll = useRef<{ height: number; top: number } | null>(null);

  const lastDmRef = useRef<HTMLDivElement>(null);
  const thinkingRef = useRef<HTMLDivElement>(null);
  const lastPromptRef = useRef<HTMLDivElement>(null);

  // Load the campaign and the story so far
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const supabase = createClient();
        const { data: campaignData, error: campaignError } = await supabase
          .from("campaigns")
          .select("*")
          .eq("id", id)
          .single();
        if (cancelled) return;
        if (campaignError) {
          setLoadError(campaignError.message);
          return;
        }
        const { data: messageData } = await supabase
          .from("campaign_messages")
          .select("*")
          .eq("campaign_id", id)
          .order("seq", { ascending: false }) // newest first, so a long adventure shows its latest turns
          .limit(300);
        if (cancelled) return;
        let loaded = campaignData as Campaign;
        // One-time: characters made before class starting gear existed receive it now.
        const grant = grantCampaignGear(loaded.character_sheet, loaded.notes);
        if (grant) {
          const { data: saved } = await supabase
            .from("campaigns")
            .update({ character_sheet: grant.sheet, notes: grant.notes, updated_at: new Date().toISOString() })
            .eq("id", id)
            .select("*")
            .single();
          if (saved) loaded = saved as Campaign;
        }
        if (cancelled) return;
        setCampaign(loaded);
        setMessages(((messageData ?? []) as CampaignMessage[]).slice().reverse());
        if ((messageData ?? []).length < 300) setNoMoreOlder(true);
      } catch (e) {
        if (!cancelled) setLoadError(errText(e, "Could not load this adventure."));
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Paint (or repaint) the portrait when this adventure is opened and the look has changed since the last one.
  const portraitAsked = useRef(false);
  useEffect(() => {
    if (!campaign || portraitAsked.current) return;
    portraitAsked.current = true;
    if (campaign.portrait_url && campaign.portrait_hash === portraitHash(campaign.character_sheet)) return;
    fetch("/api/portrait", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ campaignId: campaign.id }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: (Partial<Campaign> & { url?: string | null; hash?: string | null; pending?: boolean }) | null) => {
        if (d?.url && d.pending) {
          setCampaign((c) =>
            c ? { ...c, portrait_changed_on: d.portrait_changed_on ?? c.portrait_changed_on, portrait_changes_today: d.portrait_changes_today ?? c.portrait_changes_today } : c,
          );
          setLookPending(d.url);
        } else if (d?.url) {
          setCampaign((c) =>
            c
              ? {
                  ...c,
                  portrait_url: d.url,
                  portrait_hash: d.hash ?? c.portrait_hash,
                  portrait_changed_on: d.portrait_changed_on ?? c.portrait_changed_on,
                  portrait_changes_today: d.portrait_changes_today ?? c.portrait_changes_today,
                }
              : c,
          );
        }
      })
      .catch(() => {});
  }, [campaign]);

  async function chooseLook(keepNew: boolean) {
    if (!campaign || !lookPending) return;
    setLookBusy(true);
    setLookMsg(null);
    try {
      const res = await fetch("/api/portrait", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId: campaign.id, mode: keepNew ? "accept" : "discard", newUrl: lookPending, auto: true }),
      });
      const d = (await res.json().catch(() => null)) as { url?: string | null; hash?: string | null; failed?: boolean } | null;
      if (!res.ok || !d || d.failed) {
        setLookMsg("That did not save. Please try again.");
        return;
      }
      setCampaign((c) => (c ? { ...c, portrait_url: d.url ?? c.portrait_url, portrait_hash: d.hash ?? c.portrait_hash } : c));
      setLookPending(null);
    } catch {
      setLookMsg("That did not save. Please try again.");
    } finally {
      setLookBusy(false);
    }
  }

  // A brand-new adventure has no story yet: ask the Dungeon Master to open it from the backstory.
  useEffect(() => {
    if (!campaign || messages.length > 0 || openingStarted.current) return;
    openingStarted.current = true;
    async function writeOpening() {
      setOpeningLoading(true);
      try {
        const supabase = createClient();
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        if (!token) return;
        const response = await fetch("/api/dm/opening", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ campaignId: id }),
        });
        const data = await response.json();
        if (!response.ok) return;
        setCampaign(data.campaign as Campaign);
        setMessages(data.messages as CampaignMessage[]);
      } catch {
        // If this fails, the plain starting scene is shown and the game still works.
      } finally {
        setOpeningLoading(false);
      }
    }
    writeOpening();
  }, [campaign, messages.length, id]);

  async function loadOlder() {
    if (olderLoading.current || noMoreOlder || !campaign) return;
    const first = messages.find((m) => typeof m.seq === "number");
    if (!first || typeof first.seq !== "number") {
      setNoMoreOlder(true);
      return;
    }
    olderLoading.current = true;
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from("campaign_messages")
        .select("*")
        .eq("campaign_id", campaign.id)
        .lt("seq", first.seq)
        .order("seq", { ascending: false })
        .limit(100);
      const older = ((data ?? []) as CampaignMessage[]).slice().reverse();
      if (older.length < 100) setNoMoreOlder(true);
      if (older.length > 0) {
        const el = storyRef.current;
        restoreScroll.current = el ? { height: el.scrollHeight, top: el.scrollTop } : null;
        setMessages((cur) => [...older, ...cur]);
      }
    } finally {
      olderLoading.current = false;
    }
  }

  // Story pane: while waiting, show your prompt and the "thinking" line; after the reply, put your
  // prompt at the top so the new narration starts right below it. At the very start, show the opening.
  useEffect(() => {
    if (tab !== "adventure") return;
    // Older messages were just added above: keep the reader where they were instead of jumping.
    if (restoreScroll.current && storyRef.current) {
      const r = restoreScroll.current;
      restoreScroll.current = null;
      storyRef.current.scrollTop = storyRef.current.scrollHeight - r.height + r.top;
      return;
    }
    if (sending) thinkingRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    else if (lastPromptRef.current) lastPromptRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    else lastDmRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [messages, sending, tab]);

  async function abandonQuest(questId: string) {
    if (!campaign) return;
    const quests = (campaign.notes.quests ?? []).map((q) => (q.id === questId ? { ...q, status: "abandoned" as const } : q));
    setAbandonId(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("campaigns")
      .update({ notes: { ...campaign.notes, quests }, updated_at: new Date().toISOString() })
      .eq("id", campaign.id)
      .select("*")
      .single();
    if (!error && data) setCampaign(data as Campaign);
  }

  async function takeUpQuest(questId: string) {
    if (!campaign) return;
    const q = (campaign.notes.quests ?? []).find((x) => x.id === questId);
    if (!q) return;
    const roll = 1 + Math.floor(Math.random() * 20);
    const ok = roll >= 8;
    const quests = (campaign.notes.quests ?? []).map((x) => (x.id === questId ? (ok ? { ...x, status: "active" as const } : { ...x, unavailable: true }) : x));
    const notes = { ...campaign.notes, quests, questReclaim: [...(campaign.notes.questReclaim ?? []), { title: q.title, ok, roll }] };
    setQuestMsg(
      ok
        ? `You rolled ${roll}: "${q.title}" is still available and is active again.`
        : `You rolled ${roll}: "${q.title}" is no longer available. The Dungeon Master will tell you why in the story.`,
    );
    const supabase = createClient();
    const { data, error } = await supabase
      .from("campaigns")
      .update({ notes, updated_at: new Date().toISOString() })
      .eq("id", campaign.id)
      .select("*")
      .single();
    if (!error && data) setCampaign(data as Campaign);
  }

  async function send() {
    const text = input.trim();
    if (!text || sending || sendingRef.current || openingLoading || !campaign) return;

    sendingRef.current = true;
    setSending(true);
    setSendError(null);
    setInput("");
    // Only tell the DM about resources still named in the message the player is sending.
    const spentUses = spentUsesRef.current.filter((n) => text.toLowerCase().includes(n.toLowerCase()));
    spentUsesRef.current = [];
    const optimistic: CampaignMessage = {
      id: `local-${Date.now()}`,
      campaign_id: id,
      role: "player",
      content: text,
      rolls: [],
      created_at: new Date().toISOString(),
    };
    setMessages((m) => [...m, optimistic]);

    try {
      const supabase = createClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error("You are signed out. Reload the page.");

      const response = await fetch("/api/dm", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ campaignId: id, message: text, spentUses }),
      }).catch(() => {
        // The connection dropped, but the server may still finish and save this turn. Do not put the text back to be sent again.
        throw new Error(CONNECTION_DROPPED);
      });
      // Another turn for this adventure was saved first (a repeat send): this reply was thrown away, so show the saved story.
      if (response.status === 409) {
        window.location.reload();
        return;
      }
      // A reply that takes too long can come back as a plain error page instead of data. Treat that as "ran too long".
      const data = await response.json().catch(() => ({ error: "There was an error with the DM's narration. Check that you are only giving a prompt for one turn and possibly shorten your prompt." }));
      if (!response.ok) throw new Error(data.error ?? "The Dungeon Master could not respond.");

      if (typeof data.tokens === "number") setTokenInfo((t) => (t ? { ...t, balance: data.tokens } : t));
      setMessages((m) => [...m.filter((x) => x.id !== optimistic.id), ...(data.messages as CampaignMessage[])]);
      const updated = data.campaign as Campaign;
      setCampaign(updated);
      // A rest just finished and opened a chance to change prepared spells: show it over the story.
      if ((updated.character_sheet.spellPrep?.length ?? 0) > 0) setShowPrep(true);
    } catch (e) {
      setMessages((m) => m.filter((x) => x.id !== optimistic.id));
      // After a dropped connection the turn may still be saved, so the text is not put back (that made a second copy).
      if (!(e instanceof Error && e.message === CONNECTION_DROPPED)) setInput(text);
      setSendError(errText(e, "Something went wrong."));
    } finally {
      setSending(false);
      sendingRef.current = false;
    }
  }

  /** Asks the game to check a complaint about the latest turn and, if it is a real mistake, play that turn again. */
  async function redoTurn() {
    const reason = redoReason.trim();
    if (reason.length < 8 || sending || !campaign) return;
    setSending(true);
    setRedoError(null);
    try {
      const supabase = createClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error("You are signed out. Reload the page.");
      const response = await fetch("/api/dm", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ campaignId: id, redo: true, reason }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (data.campaign) setCampaign(data.campaign as Campaign);
        throw new Error(data.error ?? "The turn could not be redone.");
      }
      const oldIds = [...messages].reverse().filter((x) => x.role === "dm" || x.role === "player").slice(0, 2).map((x) => x.id);
      setMessages((m) => [...m.filter((x) => !oldIds.includes(x.id)), ...(data.messages as CampaignMessage[])]);
      setCampaign(data.campaign as Campaign);
      setRedoOpen(false);
      setRedoReason("");
    } catch (e) {
      setRedoError(errText(e, "Something went wrong."));
    } finally {
      setSending(false);
      sendingRef.current = false;
    }
  }

  if (loadError) {
    return (
      <main className="mx-auto max-w-xl p-6 text-neutral-100">
        <p className="mb-4 rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-200">
          Could not open this adventure: {loadError}
        </p>
        <Link href="/create" className="text-amber-300 underline">
          Create a character
        </Link>
      </main>
    );
  }

  if (!campaign) {
    return <main className="mx-auto max-w-xl p-6 text-neutral-400">Loading your adventure...</main>;
  }

  const sheet = campaign.character_sheet;
  const levelReady = canLevelUp(sheet);
  const load = partyLoad([
    { name: sheet.name, sheet },
    ...(campaign.notes.companions ?? []).filter((c) => c.inParty).map((c) => ({ name: c.sheet.name, sheet: c.sheet })),
  ]);
  const carriedLabel = `${Math.round(load.carried)}/${Math.round(load.capacity)} lb`;
  const nextXp = sheet.dragon ? null : xpForLevel(sheet.level + 1);
  const growthReady = sheet.dragon ? perkPointsLeft(sheet.dragon) > 0 || ageUpCheck(sheet.dragon).ok : false;

  // In the last two days of a free dragon trial, a dragon player gets a reminder
  const trialEnd = tokenInfo?.enforced && !tokenInfo.dragonActive && !tokenInfo.isOwner ? tokenInfo.dragonTrialUntil : null;
  const trialSoon = sheet.dragon && trialEnd && trialRunning(trialEnd) && new Date(trialEnd).getTime() - Date.now() < 2 * 86_400_000 ? trialEnd : null;

  // Item names typed or tapped into the prompt show in their rarity color
  const itemColors = new Map<string, string>();
  for (const member of [sheet, ...(campaign.notes.companions ?? []).filter((c) => c.inParty).map((c) => c.sheet)]) {
    for (const item of member.equipment) {
      const cls = rarityTextClass(rarityOf(item));
      if (cls) itemColors.set(item.name.toLowerCase(), cls);
    }
  }
  const segments = colorSegments(input, itemColors);
  const coloredInput = segments.some((seg) => seg.cls !== "");

  // Top pane shows only the Dungeon Master's narration; bottom pane shows only your prompts.
  const storedNarration = messages.filter((m) => m.role === "dm");
  const narration: CampaignMessage[] =
    storedNarration.length > 0
      ? storedNarration
      : openingLoading
        ? []
        : [
          {
            id: "opening",
            campaign_id: id,
            role: "dm",
            content: campaign.last_narration,
            rolls: [],
            created_at: campaign.created_at,
          },
        ];
  // One story: the opening, then each of your prompts followed by the Dungeon Master's reply.
  const story: CampaignMessage[] =
    storedNarration.length > 0 ? messages : [...narration, ...messages.filter((m) => m.role === "player")];
  const lastPlayerId = [...story].reverse().find((m) => m.role === "player")?.id;
  const lastDmId = [...story].reverse().find((m) => m.role === "dm")?.id;

  const coinParts = (["pp", "gp", "ep", "sp", "cp"] as const)
    .filter((k) => (sheet.coins?.[k] ?? 0) > 0)
    .map((k) => `${sheet.coins[k].toLocaleString()} ${k}`);
  const coinLabel = coinParts.length > 0 ? coinParts.join(", ") : "0 gp";

  return (
    <main className="mx-auto flex h-dvh max-w-xl flex-col text-neutral-100">
      <header className="shrink-0 border-b border-neutral-800 bg-neutral-950 px-4 pt-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="truncate text-base font-bold text-amber-100">{sheet.name}</h1>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => setShowInventory(true)}
              className="rounded-lg border border-amber-400/60 px-3 py-1 text-xs font-semibold text-amber-100"
            >
              Inventory {carriedLabel}
            </button>
            <button
              type="button"
              onClick={() => setShowSheet(true)}
              className="rounded-lg border border-amber-400/60 px-3 py-1 text-xs font-semibold text-amber-100"
            >
              Character Sheet
            </button>
          </div>
        </div>
        <p className="mt-1 text-xs font-semibold text-amber-200">
          Gold: {coinLabel}
        </p>
        <div className="mt-1 flex items-center justify-between gap-2 text-xs text-neutral-400">
          <span>
            {sheet.dragon
              ? `Level ${sheet.level} (${DRAGON_AGES[sheet.dragon.age].name} ${DRAGON_COLORS[sheet.dragon.color].name} Dragon) / XP this age ${sheet.dragon.xpInAge} (next level in ${dragonNextStep(sheet.dragon.age, sheet.dragon.xpInAge, sheet.dragon.hatchLegacy).cost - dragonNextStep(sheet.dragon.age, sheet.dragon.xpInAge, sheet.dragon.hatchLegacy).have})`
              : `Level ${sheet.level} (${describeClassLevels(getClassLevels(sheet))}) / XP ${sheet.xp}`}
            {nextXp !== null ? ` of ${nextXp}` : ""}
          </span>
          {masteryWaiting(campaign) && (
            <button
              type="button"
              onClick={() => setShowMastery(true)}
              className="shrink-0 animate-pulse rounded-lg border border-amber-400 px-3 py-1 text-xs font-bold text-amber-100"
            >
              Weapon Mastery
            </button>
          )}
          {pendingMiFeats(sheet).length > 0 && (
            <button
              type="button"
              onClick={() => setShowMi(true)}
              className="shrink-0 animate-pulse rounded-lg border border-amber-400 px-3 py-1 text-xs font-bold text-amber-100"
            >
              Choose Spells
            </button>
          )}
          {(sheet.spellPrep?.length ?? 0) > 0 && (
            <button
              type="button"
              onClick={() => setShowPrep(true)}
              className="shrink-0 animate-pulse rounded-lg border border-amber-400 px-3 py-1 text-xs font-bold text-amber-100"
            >
              Prepare Spells
            </button>
          )}
          {isHybridSheet(sheet) && traitPoints(sheet) > 0 && (
            <button
              type="button"
              onClick={() => setShowTraits(true)}
              className="shrink-0 animate-pulse rounded-lg bg-amber-400 px-3 py-1 text-xs font-bold text-neutral-950"
            >
              Trait ({traitPoints(sheet)})
            </button>
          )}
          {sheet.dragon && (
            <button
              type="button"
              onClick={() => setShowGrowth(true)}
              className={`shrink-0 rounded-lg px-3 py-1 text-xs font-bold ${growthReady ? "animate-pulse bg-amber-400 text-neutral-950" : "border border-amber-400 text-amber-100"}`}
            >
              Growth
            </button>
          )}
          {levelReady && (
            <button
              type="button"
              onClick={() => setShowLevelUp(true)}
              className="shrink-0 animate-pulse rounded-lg bg-amber-400 px-3 py-1 text-xs font-bold text-neutral-950"
            >
              Level Up!
            </button>
          )}
        </div>
        <div className="mt-0.5 text-xs text-amber-200/80">{formatClock(getClock(campaign.notes))}</div>
        <nav className="mt-2 flex gap-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex-1 rounded-t-lg px-2 py-2 text-sm font-medium ${
                tab === t.id ? "bg-neutral-800 text-amber-100" : "text-neutral-400"
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      {tab === "adventure" && (
        <>
          {/* TOP: Dungeon Master narration */}
          <section
            ref={storyRef}
            onScroll={(e) => {
              if (e.currentTarget.scrollTop < 120) void loadOlder();
            }}
            className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
          >
            {!noMoreOlder && messages.length > 0 && (
              <p className="mb-2 text-center text-[11px] text-neutral-500">Scroll up for earlier messages...</p>
            )}
            <div className="space-y-4">
              {story.map((m) =>
                m.role === "player" ? (
                  <div
                    key={m.id}
                    ref={m.id === lastPlayerId ? lastPromptRef : undefined}
                    className="scroll-mt-2 whitespace-pre-wrap rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm leading-relaxed text-amber-50"
                  >
                    <span className="mb-1 block text-[10px] uppercase tracking-wide text-amber-200/70">You</span>
                    {m.content}
                  </div>
                ) : (
                  <div key={m.id} ref={m.id === lastDmId ? lastDmRef : undefined} className="scroll-mt-2">
                    <DmBubble message={m} showCost={isOwner} />
                    {m.id === lastDmId && !sending && (
                      <p className="mt-1 text-xs text-neutral-500">
                        If you think the DM made a mistake or error, let it know by telling it out of character, in parentheses: (OOC: ...)
                      </p>
                    )}
                  </div>
                ),
              )}
              {openingLoading && (
                <div className="text-sm italic text-neutral-500">
                  The Dungeon Master is setting the scene from your backstory...
                </div>
              )}
              {sending && (
                <div ref={thinkingRef} className="text-sm italic text-neutral-500">
                  The Dungeon Master is thinking...
                </div>
              )}
            </div>
          </section>

          {/* BOTTOM: the input box */}
          <section className="shrink-0 border-t border-amber-400/30 bg-neutral-950">
            <div className="shrink-0 border-t border-neutral-800 p-3">
              {sendError && (
                <p className="mb-2 rounded-lg border border-red-500/50 bg-red-500/10 p-2 text-xs text-red-200">
                  {sendError}
                </p>
              )}
              <div className="flex items-end gap-2">
                <div className="relative flex flex-1 rounded-xl bg-neutral-900">
                {coloredInput && (
                  <div
                    ref={mirrorRef}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words rounded-xl border border-transparent p-3 text-base text-neutral-100"
                  >
                    {segments.map((seg, i) => (
                      <span key={i} className={seg.cls}>
                        {seg.text}
                      </span>
                    ))}
                    {input.endsWith("\n") ? "\u200b" : ""}
                  </div>
                )}
                <textarea
                  value={input}
                  onScroll={(e) => {
                    if (mirrorRef.current) mirrorRef.current.scrollTop = e.currentTarget.scrollTop;
                  }}
                  onChange={(e) => setInput(e.target.value)}
                  rows={4}
                  maxLength={/^\s*ooc\s*:/i.test(input) ? 1500 : 400}
                  disabled={sending || openingLoading}
                  placeholder="What do you do?"
                  className={`w-full flex-1 resize-none rounded-xl border border-neutral-700 bg-transparent p-3 text-base outline-none focus:border-amber-400 disabled:opacity-60 ${coloredInput ? "text-transparent caret-neutral-100" : ""}`}
                />
                {input.length >= 300 && (
                  <p className={`pointer-events-none absolute bottom-1 right-3 rounded bg-neutral-900/80 px-1 text-xs ${input.length >= (/^\s*ooc\s*:/i.test(input) ? 1500 : 400) ? "text-red-300" : "text-neutral-400"}`}>
                    {input.length} / {/^\s*ooc\s*:/i.test(input) ? 1500 : 400}. One turn at a time works best.
                  </p>
                )}
                </div>
                <div className="flex shrink-0 flex-col items-stretch gap-1.5 self-stretch">
                  <Link
                    href="/tokens"
                    className={`rounded-xl border px-2 py-1 text-center text-xs font-semibold leading-tight ${
                      tokenInfo?.enforced && !tokenInfo.isOwner && tokenInfo.balance < LOW_TOKENS
                        ? "animate-pulse border-red-500 bg-red-500/15 text-red-300"
                        : "border-neutral-700 bg-neutral-900 text-amber-200"
                    }`}
                    aria-label={`You have ${tokenInfo?.enforced ? tokenInfo.balance : PLACEHOLDER_TOKENS} tokens. Tap to get more.`}
                  >
                    Tokens:
                    <br />
                    {tokenInfo?.enforced ? (tokenInfo.isOwner ? "Free play" : tokenInfo.balance.toLocaleString("en-US")) : PLACEHOLDER_TOKENS}
                  </Link>
                  <button
                    type="button"
                    onClick={send}
                    disabled={sending || openingLoading || input.trim().length === 0}
                    className="mt-auto rounded-xl bg-amber-400 px-4 py-3 font-bold text-neutral-950 disabled:opacity-40"
                  >
                    Send
                  </button>
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      {tab === "spellbook" && (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 pt-4">
          <Abilities
            campaign={campaign}
            onUse={(name) => {
              setInput((cur) => `${cur}${cur && !/\s$/.test(cur) ? " " : ""}I use ${name}.`);
              setTab("adventure");
            }}
          />
          <Spellbook
            campaign={campaign}
            onPickSpell={(name) => {
              setInput((cur) => `${cur}${cur && !/\s$/.test(cur) ? " " : ""}I cast ${name}.`);
              setTab("adventure");
            }}
          />
        </div>
      )}

      {tab === "notes" && (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 pt-4">
          <div className="mb-4 flex flex-wrap gap-2">
            {(["all", "quests", "people", "places", "groups", "items", "events"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setNoteFilter(f)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize ${
                  noteFilter === f ? "border-amber-400 bg-amber-400/20 text-amber-100" : "border-neutral-700 text-neutral-400"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          {(noteFilter === "all" || noteFilter === "quests") && (
            <Panel title="Quests">
              {(() => {
                const all = campaign.notes.quests ?? [];
                const active = [...all.filter((q) => q.status === "active")].sort((x, y) => Number(y.kind === "main") - Number(x.kind === "main"));
                const done = all.filter((q) => q.status === "done");
                const dropped = all.filter((q) => q.status === "abandoned");
                if (all.length === 0) {
                  return <p className="text-sm text-neutral-500">No quests yet. The Dungeon Master adds them as the story gives you goals.</p>;
                }
                const card = (q: (typeof all)[number], muted: boolean) => (
                  <li key={q.id} className={muted ? "opacity-60" : ""}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-medium text-neutral-100">
                        {muted && q.status === "done" ? "\u2713 " : ""}
                        {q.kind === "main" ? "Main: " : ""}
                        {q.title}
                      </span>
                      {q.xp > 0 && <span className="shrink-0 text-xs text-amber-200">{q.xp} XP</span>}
                    </div>
                    <p>{q.detail}</p>
                    {q.from && (
                      <p className="text-xs text-neutral-500">
                        Given by {q.from}
                        {q.where ? ` at ${q.where}` : ""}
                      </p>
                    )}
                    {(q.milestones ?? []).length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-xs">
                        {(q.milestones ?? []).map((m) => (
                          <li key={m.text} className={m.done ? "text-neutral-500" : "text-neutral-300"}>
                            {m.done ? "\u2713 " : "\u25CB "}
                            {m.text}
                            {m.xp > 0 ? ` (${m.xp} XP)` : ""}
                          </li>
                        ))}
                      </ul>
                    )}
                    {q.status === "active" && q.kind === "side" && (
                      <div className="mt-1">
                        {abandonId === q.id ? (
                          <span className="text-xs text-red-300">
                            Abandon this quest?{" "}
                            <button type="button" onClick={() => void abandonQuest(q.id)} className="font-semibold underline">
                              Yes, abandon
                            </button>{" "}
                            <button type="button" onClick={() => setAbandonId(null)} className="underline">
                              Keep it
                            </button>
                          </span>
                        ) : (
                          <button type="button" onClick={() => setAbandonId(q.id)} className="rounded-full border border-neutral-700 px-2 py-0.5 text-xs text-neutral-400">
                            Abandon
                          </button>
                        )}
                      </div>
                    )}
                    {q.status === "abandoned" && (
                      <div className="mt-1 text-xs">
                        {q.unavailable ? (
                          <span className="text-neutral-500">No longer available.</span>
                        ) : (
                          <button type="button" onClick={() => void takeUpQuest(q.id)} className="rounded-full border border-neutral-600 px-2 py-0.5 text-neutral-300">
                            Take up again (roll the dice)
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
                return (
                  <div className="space-y-4 text-sm text-neutral-300">
                    {questMsg && <p className="rounded-lg border border-amber-400/40 bg-amber-400/10 p-2 text-xs text-amber-100">{questMsg}</p>}
                    {active.length > 0 ? <ul className="space-y-3">{active.map((q) => card(q, false))}</ul> : <p className="text-neutral-500">No active quests.</p>}
                    {done.length > 0 && (
                      <div>
                        <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">Completed</h4>
                        <ul className="space-y-3">{done.map((q) => card(q, true))}</ul>
                      </div>
                    )}
                    {dropped.length > 0 && (
                      <div>
                        <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">Abandoned</h4>
                        <ul className="space-y-3">{dropped.map((q) => card(q, true))}</ul>
                      </div>
                    )}
                  </div>
                );
              })()}
            </Panel>
          )}
          {(noteFilter === "all" || noteFilter === "groups") && (campaign.notes.traps?.traps.length ?? 0) > 0 && (
            <Panel title="Traps and snares">
              {(() => {
                const traps = campaign.notes.traps?.traps ?? [];
                const snares = traps.filter((t) => t.kind === "snare").length;
                const iron = traps.filter((t) => t.kind === "iron").length;
                const fish = traps.filter((t) => t.kind === "fish").length;
                return (
                  <p className="text-sm text-neutral-300">
                    {[snares > 0 ? `${snares} snare${snares === 1 ? "" : "s"}` : "", iron > 0 ? `${iron} iron hunting trap${iron === 1 ? "" : "s"}` : "", fish > 0 ? `${fish} fish trap${fish === 1 ? "" : "s"}` : ""]
                      .filter(Boolean)
                      .join(", ")}{" "}
                    set. Check them to see what they hold.
                  </p>
                );
              })()}
            </Panel>
          )}
          {(noteFilter === "all" || noteFilter === "groups") && (campaign.notes.domain?.orgs.length ?? 0) > 0 && (
            <Panel title="Your groups">
              <ul className="space-y-2 text-sm text-neutral-300">
                {campaign.notes.domain?.orgs.map((o) => (
                  <li key={o.id}>
                    <span className="font-medium text-neutral-100">{o.name}</span>
                    {`: ${looseCount(o.members)} members.`}
                    {o.known && (
                      <span className="mt-1 block">{`Steward's last report (day ${o.known.day}): income about ${Math.round(o.known.incomeGp30)} gp a month, upkeep about ${Math.round(o.known.upkeepGp30)} gp, ${o.known.treasury} gp in the coffers.`}</span>
                    )}
                    {o.resources && <span className="mt-1 block whitespace-pre-line text-neutral-200">{o.resources}</span>}
                    <span className="mt-1 block whitespace-pre-line">{o.task}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {(noteFilter === "all" || noteFilter === "people") && (
            <NoteList title="People" empty="No key NPCs recorded yet." entries={campaign.notes.npcs} />
          )}
          {(noteFilter === "all" || noteFilter === "places") && (
            <NoteList
              title="Places"
              empty="No places recorded yet."
              entries={(campaign.notes.world?.places ?? [])
                .filter((p) => p.visited || p.known || p.id === campaign.notes.world?.current)
                .map((p) => ({ title: p.name, details: [p.note, p.state, recordText(p) ? `Record: ${recordText(p)}.` : ""].filter(Boolean).join(" ") }))}
            />
          )}
          {(noteFilter === "all" || noteFilter === "groups") && (
            <p className="mb-4 rounded-lg border border-neutral-800 bg-neutral-900 p-3 text-xs text-neutral-400">
              You can start a group of your own: a guild, an organization, a gang, or even a kingdom. Just tell the Dungeon Master what you want to build, and it will show up here.
            </p>
          )}
          {(noteFilter === "all" || noteFilter === "groups") && (
            <NoteList title="Other groups" empty="No other groups recorded yet." entries={campaign.notes.groups ?? []} />
          )}
          {(noteFilter === "all" || noteFilter === "items") && (
            <>
              {(() => {
                const owners = [
                  { who: "", list: campaign.character_sheet.equipment },
                  ...(campaign.notes.companions ?? []).filter((c) => c.inParty).map((c) => ({ who: c.sheet.name, list: c.sheet.equipment })),
                ];
                const quest = owners.flatMap((o) => o.list.filter((e) => categoryOf(e) === "Quest Item").map((e) => ({ e, who: o.who })));
                if (quest.length === 0) return null;
                return (
                  <Panel title="Quest items">
                    <ul className="space-y-1 text-sm text-neutral-300">
                      {quest.map(({ e, who }, i) => (
                        <li key={`${who}-${e.name}-${i}`}>
                          {e.name}
                          {e.quantity > 1 ? ` x${e.quantity}` : ""}
                          {e.notes ? ` (${e.notes})` : ""}
                          {who ? <span className="text-neutral-500"> - carried by {who}</span> : null}
                        </li>
                      ))}
                    </ul>
                  </Panel>
                );
              })()}
              <NoteList title="Items" empty="No notable items recorded yet." entries={campaign.notes.items} />
            </>
          )}
          {(noteFilter === "all" || noteFilter === "events") && (
            <NoteList title="Events" empty="No events recorded yet." entries={campaign.notes.events} />
          )}
        </div>
      )}

      {lookPending && (
        <PortraitChoice
          oldUrl={campaign.portrait_url ?? null}
          newUrl={lookPending}
          busy={lookBusy}
          message={lookMsg}
          note="Your character's look changed in the story, so the portrait was repainted. Keeping the old picture keeps the story's new look on your sheet; only the picture stays as it was."
          onKeepNew={() => chooseLook(true)}
          onKeepOld={() => chooseLook(false)}
        />
      )}

      {trialSoon && !trialHidden && (
        <div className="fixed inset-x-3 top-3 z-40 mx-auto max-w-md rounded-xl border border-amber-400 bg-neutral-900 p-3 text-sm text-neutral-200 shadow-lg" role="status">
          <p>
            <span className="font-bold text-amber-100">Your dragon trial ends in {trialLeft(trialSoon)}.</span> You will not be charged, and your dragon stays saved. Get Dragon Access to keep playing it.
          </p>
          <div className="mt-2 flex gap-2">
            <Link href="/tokens" className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-neutral-950">
              Keep my dragon
            </Link>
            <button type="button" onClick={() => setTrialHidden(true)} className="rounded-lg border border-neutral-600 px-3 py-1.5 text-xs font-semibold">
              Later
            </button>
          </div>
        </div>
      )}

      {guestPrompt && <GuestSavePrompt returning onContinue={() => setGuestPrompt(false)} />}

      {showSheet && (
        <SheetModal
          campaign={campaign}
          onClose={() => setShowSheet(false)}
          onCompanionLevels={() => {
            setShowSheet(false);
            setShowCompanionLevels(true);
          }}
          onPortrait={(u) => setCampaign((c) => (c ? { ...c, ...u } : c))}
          onUseAttack={(attack) => {
            setInput((cur) => `${cur}${cur && !/\s$/.test(cur) ? " " : ""}I use ${attack}.`);
            setShowSheet(false);
            setTab("adventure");
          }}
          onUseResourceText={(name) => {
            setInput((cur) => `${cur}${cur && !/\s$/.test(cur) ? " " : ""}I use ${name}.`);
            spentUsesRef.current = [...spentUsesRef.current.filter((n) => n !== name), name];
            setShowSheet(false);
            setTab("adventure");
          }}
          onCompanionCast={(who, spell) => {
            setInput((cur) => `${cur}${cur && !/\s$/.test(cur) ? " " : ""}${who} casts ${spell}.`);
            setShowSheet(false);
            setTab("adventure");
          }}
        />
      )}
      {showMastery && masteryWaiting(campaign) && (
        <PartyMasteryModal
          campaign={campaign}
          onClose={() => setShowMastery(false)}
          onDone={(updated) => setCampaign(updated)}
        />
      )}
      {showClassChoice && (campaign.notes.classChoice ?? []).length > 0 && (
        <CompanionClassChoice
          campaign={campaign}
          onClose={() => setShowClassChoice(false)}
          onDone={({ campaign: updated, message }) => {
            setCampaign(updated);
            if (message) setMessages((m) => [...m, message]);
          }}
        />
      )}
      {showMi && pendingMiFeats(sheet).length > 0 && (
        <MagicInitiateModal campaign={campaign} onClose={() => setShowMi(false)} onDone={(updated) => setCampaign(updated)} />
      )}
      {showPrep && (sheet.spellPrep?.length ?? 0) > 0 && (
        <SpellPrepModal
          campaign={campaign}
          onClose={() => setShowPrep(false)}
          onDone={(updated) => setCampaign(updated)}
        />
      )}

      {showLevelPrompt && !showLevelUp && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-2xl border-2 border-amber-400 bg-neutral-950 p-5 text-center shadow-2xl">
            <h2 className="text-xl font-bold text-amber-100">Level Up!</h2>
            <p className="mt-2 text-sm text-neutral-200">
              {sheet.name} has earned enough experience to reach level {sheet.level + 1}. You can level up right now, and no rest is needed.
            </p>
            <button
              type="button"
              onClick={() => {
                setShowLevelPrompt(false);
                setShowLevelUp(true);
              }}
              className="mt-4 w-full rounded-xl bg-amber-400 p-3 text-base font-bold text-neutral-950"
            >
              Choose my level-up
            </button>
            <button
              type="button"
              onClick={() => {
                setLaterAtLevel(sheet.level);
                setShowLevelPrompt(false);
              }}
              className="mt-2 w-full rounded-xl border border-neutral-600 p-2 text-sm text-neutral-300"
            >
              Later
            </button>
          </div>
        </div>
      )}

      {showTraits && (
        <HybridTraitModal
          campaign={campaign}
          onClose={() => setShowTraits(false)}
          onDone={({ campaign: updated, message }) => {
            setCampaign(updated);
            if (message) setMessages((m) => [...m, message]);
            setShowTraits(false);
          }}
        />
      )}

      {showGrowth && (
        <DragonGrowthModal
          campaign={campaign}
          onClose={() => setShowGrowth(false)}
          onDone={({ campaign: updated, message }) => {
            setCampaign(updated);
            if (message) setMessages((m) => [...m, message]);
            setShowGrowth(false);
          }}
        />
      )}

      {showLevelUp && (
        <LevelUpModal
          campaign={campaign}
          onClose={() => setShowLevelUp(false)}
          onDone={({ campaign: updated, message }) => {
            setCampaign(updated);
            if (message) setMessages((m) => [...m, message]);
            setShowLevelUp(false);
            // A Monster Hybrid who chose a Trait Point instead of an ability increase or feat can spend it right away
            if (traitPoints(updated.character_sheet) > traitPoints(campaign.character_sheet)) setShowTraits(true);
            else if ((updated.notes.companions ?? []).some((c) => c.inParty && c.sheet.level < updated.character_sheet.level)) {
              setShowCompanionLevels(true);
            }
          }}
        />
      )}

      {showInventory && <InventoryModal campaign={campaign} onClose={() => setShowInventory(false)} onChange={(updated) => setCampaign(updated)}
          onPickText={(text) => {
            setInput((cur) => `${cur}${cur && !/\s$/.test(cur) ? " " : ""}${text}`);
            setShowInventory(false);
          }}
        />}


      {showCompanionLevels && (
        <CompanionLevelUps
          campaign={campaign}
          onClose={() => setShowCompanionLevels(false)}
          onChoose={(id) => {
            setShowCompanionLevels(false);
            setLevelingCompanion(id);
          }}
          onDone={({ campaign: updated, message }) => {
            setCampaign(updated);
            if (message) setMessages((m) => [...m, message]);
            if (!(updated.notes.companions ?? []).some((c) => c.inParty && c.sheet.level < updated.character_sheet.level)) {
              setShowCompanionLevels(false);
            }
          }}
        />
      )}

      {levelingCompanion &&
        (() => {
          const comp = (campaign.notes.companions ?? []).find((c) => c.id === levelingCompanion);
          if (!comp) return null;
          // The companion shares the player's experience, so they have earned the levels the player has
          const virtual: Campaign = { ...campaign, character_sheet: { ...comp.sheet, xp: Math.max(comp.sheet.xp, campaign.character_sheet.xp, xpForLevel(campaign.character_sheet.level) ?? 0) } };
          return (
            <LevelUpModal
              campaign={virtual}
              companionId={comp.id}
              onClose={() => setLevelingCompanion(null)}
              onDone={({ campaign: updated, message }) => {
                setCampaign(updated);
                if (message) setMessages((m) => [...m, message]);
                setLevelingCompanion(null);
                if ((updated.notes.companions ?? []).some((c) => c.inParty && c.sheet.level < updated.character_sheet.level)) {
                  setShowCompanionLevels(true);
                }
              }}
            />
          );
        })()}
    </main>
  );
}
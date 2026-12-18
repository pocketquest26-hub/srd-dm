"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import AssistantView from "@/components/party/AssistantView";
import RoundView from "@/components/party/RoundView";
import { partyFetch, type PartyAction } from "@/components/party/partyClient";
import { MODE_NAMES, type PartyView } from "@/lib/party";


export default function PartyPlayPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [party, setParty] = useState<PartyView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [outOfTokens, setOutOfTokens] = useState(false);
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    const r = await partyFetch<{ party: PartyView; roundError: string | null }>(`/api/party/${id}`);
    if (r.ok) {
      setParty(r.data.party);
      if (r.data.roundError) setNotice(r.data.roundError);
      setError(null);
    } else setError(r.error);
  }, [id]);

  useEffect(() => {
    void refresh();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 4000);
    return () => clearInterval(t);
  }, [refresh]);

  const act: PartyAction = async (body) => {
    busy.current = true;
    setNotice(null);
    const r = await partyFetch<{ party?: PartyView; roundError?: string | null; left?: boolean; ended?: boolean }>(`/api/party/${id}`, body);
    busy.current = false;
    if (!r.ok) {
      if (r.code === "no_tokens") setOutOfTokens(true);
      setNotice(r.error);
      return false;
    }
    if (r.data.left || r.data.ended) {
      router.push("/party");
      return true;
    }
    if (r.data.party) setParty(r.data.party);
    if (r.data.roundError) setNotice(r.data.roundError);
    return true;
  };

  if (error && !party)
    return (
      <main className="mx-auto min-h-screen max-w-xl bg-neutral-950 p-5 text-neutral-100">
        <p className="rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>
        <Link href="/party" className="mt-4 inline-block text-sm underline">
          Back to Play Together
        </Link>
      </main>
    );
  if (!party) return <main className="min-h-screen bg-neutral-950 p-5 text-neutral-400">Loading the party…</main>;

  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-neutral-950 p-4 pb-28 text-neutral-100">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Link href="/party" className="text-xs text-neutral-500 underline">
          All parties
        </Link>
        <span className="text-xs text-neutral-500">
          {MODE_NAMES[party.mode]} · Code <span className="font-mono text-amber-200">{party.inviteCode}</span>
        </span>
      </div>
      <h1 className="text-2xl font-bold text-amber-100">{party.name}</h1>
      {notice && (
        <p className="my-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-100">
          {notice}
          {outOfTokens && (
            <Link href="/tokens" className="ml-2 font-semibold underline">
              Get tokens
            </Link>
          )}
        </p>
      )}
      {party.mode === "assistant" ? <AssistantView party={party} act={act} /> : <RoundView party={party} act={act} />}
    </main>
  );
}

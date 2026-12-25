import { useEffect, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

type Guest = { address: string; until_at: string; pending: boolean };

export async function guestRequest(name: "guest_list" | "manage_guest" | "claim_guest", params = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw Error();
  const response = await fetch("/rest/v1/rpc/" + name, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(12000),
    headers: { Authorization: "Bearer " + session.access_token, "Content-Type": "application/json" },
    body: JSON.stringify(params)
  });
  if (!response.ok) throw Error();
  return response;
}

export function Guests() {
  const [rows, setRows] = useState<Guest[]>([]);
  const [email, setEmail] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");

  async function refresh() {
    setBusy(true);
    try {
      setRows(await (await guestRequest("guest_list")).json());
    } catch {
      setRows([]);
      setMessage("Couldn’t load guest access. Refresh to check the latest changes.");
    } finally { setBusy(false); }
  }
  useEffect(() => { void refresh(); }, []);

  async function change(address: string, action: "grant" | "revoke") {
    const until = new Date(date);
    if (action === "grant" && !(until.getTime() > Date.now())) {
      return setMessage("Choose a future expiration.");
    }
    const question = action === "grant" ? "Allow " + address + " until " + until.toLocaleString() : "Revoke access for " + address;
    if (busy || !window.confirm(question + "?")) return;
    setBusy(true);
    try {
      await guestRequest("manage_guest", { address, action, until_at: action === "grant" ? until.toISOString() : null });
      setMessage(action === "grant" ? "Access saved. Share the sign-in link directly with your guest." : "Access revoked.");
      setEmail(""); setDate("");
    } catch { setMessage("Couldn’t confirm the change. Check the address and guest list."); }
    await refresh();
  }

  return <AppLayout><section className="max-w-2xl space-y-5">
    <h1 className="text-2xl font-bold">Guest access</h1>
    <p>Guests can use shared lights, save personal favorites and read the guide and transit updates.</p>
    <p className="text-sm text-muted-foreground">Send {location.origin}/auth yourself. Guests must sign in with the Google account you approve. No email is sent.</p>
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); void change(email.trim().toLowerCase(), "grant"); }}>
      <label className="block">Google email<Input required type="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label className="block">Access ends ({Intl.DateTimeFormat().resolvedOptions().timeZone})
        <Input required type="datetime-local" value={date} onChange={e => setDate(e.target.value)} /></label>
      <Button disabled={busy}>Save guest access</Button>
    </form>
    <p role="status">{busy ? "Updating guest list…" : message}</p>
    <h2 className="text-lg font-semibold">Guests</h2>
    {!busy && !rows.length && !message && <p>No guests yet.</p>}
    {rows.map(row => <div key={row.address} className="flex flex-wrap gap-3 items-center border-t pt-3">
      <div className="flex-1 break-all"><strong>{row.address}</strong>
        <p className="text-sm">{Date.parse(row.until_at) <= Date.now() ? "Expired" : row.pending ? "Awaiting sign-in until" : "Approved until"} {new Date(row.until_at).toLocaleString()}</p>
      </div>
      <Button disabled={busy} variant="outline" onClick={() => { setEmail(row.address); setDate(""); window.scrollTo(0,0); }}>Change expiry</Button>
      <Button disabled={busy} variant="destructive" onClick={() => change(row.address,"revoke")}>Revoke</Button>
    </div>)}
  </section></AppLayout>;
}

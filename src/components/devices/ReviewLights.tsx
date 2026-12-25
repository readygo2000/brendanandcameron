import { useMemberAccess } from "@/contexts/MemberAccess";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

type Props = { device: { id: string; name: string; device_type?: string | null }; isAdmin: boolean };

export function ReviewLights({ device, isAdmin }: Props) {
  const member = useMemberAccess();
  const { toast } = useToast();
  const [busy, setBusy] = useState("");
  const [feedback, setFeedback] = useState("");
  const dim = device.device_type === "Light-Dimmable";
  const enabled = import.meta.env.VITE_LAMP_TEST === "lights" && (dim || device.device_type === "Light-On/Off");
  if (!enabled || !(isAdmin || member)) return <span className="text-xs text-muted-foreground">Controls disabled</span>;

  const actions = dim ? ["off", "25", "50", "75", "100"] : ["on", "off"];
  const label = (value: string) => value === "on" ? "On" : value === "off" ? "Off" : value + "%";
  async function send(value: string) {
    if (busy || !window.confirm("Set " + device.name + " to " + label(value) + "?")) return;
    setBusy(value);
    let reason = "Check the light before trying again.";
    try {
      const {data: {session}} = await supabase.auth.getSession();
      if (!session) { reason = "Sign in again."; throw Error(); }
      const path = "/pilot/lights/" + device.id + "/";
      const result = await fetch(path + value, {
        method: "POST", headers: {Authorization: "Bearer " + session.access_token},
        redirect: "error", signal: AbortSignal.timeout(15000)
      });
      if (result.status === 429) reason = "Too many requests. Wait a moment before trying again.";
      if ([401,403].includes(result.status)) reason = "Check your access or sign in again.";
      if (!result.ok) throw Error();
      const reply = await result.json();
      if (!reply.accepted || reply.confirmed !== true) throw Error();
      setFeedback("Last confirmed " + label(value) + " at " + new Date().toLocaleTimeString());
      toast({title: "Device confirmed the change", description: device.name + " · " + label(value)});
    } catch {
      setFeedback("Unconfirmed. " + reason);
      toast({title:"Command unconfirmed", description:reason, variant:"destructive"});
    } finally { setBusy(""); }
  }
  return <div className="flex flex-wrap gap-1" onClick={e=>e.stopPropagation()}>
    {actions.map(value=><Button key={value} size="sm" variant="outline" className="flex-1 px-2"
      aria-label={device.name + " " + label(value)} disabled={!!busy} onClick={()=>send(value)}>
      {busy===value ? "…" : label(value)}
    </Button>)}
    <span role="status" className="basis-full text-xs text-muted-foreground">{busy ? "Waiting for device…" : feedback}</span>
  </div>;
}

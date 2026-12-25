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
  const single = import.meta.env.VITE_LAMP_TEST === "yes" && device.id === import.meta.env.VITE_PILOT_DEVICE_ID;
  const dim = device.device_type === "Light-Dimmable";
  const enabled = import.meta.env.VITE_LAMP_TEST === "lights" && (dim || device.device_type === "Light-On/Off");
  if (!(isAdmin || (member && enabled)) || !(enabled || single)) return <span className="text-xs text-muted-foreground">Controls disabled</span>;

  const actions = dim ? ["off", "25", "50", "75", "100"] : ["on", "off"];
  const label = (value: string) => value === "on" ? "On" : value === "off" ? "Off" : value + "%";
  async function send(value: string) {
    if (busy || !window.confirm("Set " + device.name + " to " + label(value) + "?")) return;
    setBusy(value);
    try {
      const {data: {session}} = await supabase.auth.getSession();
      if (!session) throw Error();
      const path = single ? "/pilot/head-lamp/" : "/pilot/lights/" + device.id + "/";
      const result = await fetch(path + value, {
        method: "POST", headers: {Authorization: "Bearer " + session.access_token},
        redirect: "error", signal: AbortSignal.timeout(15000)
      });
      const reply = await result.json();
      if (!result.ok || !reply.accepted) throw Error();
      toast({title: reply.confirmed ? "Device confirmed the change" : "IFTTT accepted the command", description: device.name + " · " + label(value)});
    } catch {
      toast({title:"Command unconfirmed", description:"Check the light before trying again.", variant:"destructive"});
    } finally { setBusy(""); }
  }
  return <div className="flex flex-wrap gap-1" onClick={e=>e.stopPropagation()}>
    {actions.map(value=><Button key={value} size="sm" variant="outline" className="flex-1 px-2"
      aria-label={device.name + " " + label(value)} disabled={!!busy} onClick={()=>send(value)}>
      {busy===value ? "…" : label(value)}
    </Button>)}
  </div>;
}

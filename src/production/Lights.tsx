import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Star } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Input } from "@/components/ui/input";
import { ReviewLights } from "@/components/devices/ReviewLights";
import { useDeviceFavorites } from "@/hooks/useDeviceFavorites";
import { useMemberAccess } from "@/contexts/MemberAccess";
import { supabase } from "@/integrations/supabase/client";

export function Lights({ user, home = false }: { user: string; home?: boolean }) {
  const member = useMemberAccess();
  const favorites = useDeviceFavorites(user);
  const [search,setSearch] = useState("");
  const [saving,setSaving] = useState(false);
  const [message,setMessage] = useState("");
  const devices = useQuery({
    queryKey: ["switches",user],
    queryFn: async () => {
      const {data,error} = await supabase.from("devices").select("id,name,room,device_type").order("name");
      if (error) throw error;
      return data;
    }
  });
  const visible = devices.data?.filter(d => home ? favorites.isFavorite(d.id) :
    (d.name+" "+d.room).toLowerCase().includes(search.trim().toLowerCase()));
  return <AppLayout>
    <div className="flex justify-between items-center mb-4">
      <h1 className="text-2xl font-bold">{home ? "Favorite lights" : "Devices"}</h1>
      {home && <Link className="underline" to="/devices">All devices</Link>}
    </div>
    {!home && <Input type="search" aria-label="Search lights or rooms" placeholder="Search lights or rooms" value={search} onChange={e=>setSearch(e.target.value)} />}
    <p role="status" className="my-3 text-sm">{devices.isError ? "Couldn’t load lights. Refresh to try again." :
      devices.isLoading || favorites.loading ? "Loading lights…" : message || (!visible?.length ?
        home ? "Choose a star in Devices to pin a light here." : "No matching lights." : "")}</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{visible?.map(d => <article key={d.id} className="space-y-4 rounded-lg border bg-background p-4">
      <div className="flex items-start justify-between"><div><h2 className="font-semibold">{d.name}</h2>
        <p className="text-sm text-muted-foreground">{d.room}</p></div>
        <button className="p-2" disabled={saving || favorites.loading} aria-label={"Favorite "+d.name} aria-pressed={favorites.isFavorite(d.id)}
          onClick={async () => {
            setSaving(true);
            try { const result=await favorites.toggleFavorite(d.id); setMessage(result.error || ""); }
            finally { setSaving(false); }
          }}><Star className={favorites.isFavorite(d.id) ? "fill-accent" : ""}/></button>
      </div>
      <ReviewLights device={d} isAdmin={!member}/>
    </article>)}</div>
  </AppLayout>;
}

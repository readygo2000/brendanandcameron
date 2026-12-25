import { useEffect, useState } from 'react'
import { supabase } from './integrations/supabase/client'
import App from './App'
import { MemberAccess } from './contexts/MemberAccess'

import { guestRequest } from './production/Guests'
const live = import.meta.env.VITE_COTTAGE_PRODUCTION === 'yes'

export default function Review(){
  const [status,setStatus]=useState(live ? 'Checking access…' : 'Checking your private preview…')
  const [access, setAccess] = useState<{id:string, member:boolean} | null>(null)
  useEffect(()=>{
    const auth=supabase.auth
    let active = true, sequence = 0
    let timer: ReturnType<typeof setTimeout>
    const deny = (message:string) => { setAccess(null); setStatus(message) }
    const check = async () => {
      const current = ++sequence
      clearTimeout(timer)
      try {
        const expectedOrigin = import.meta.env.VITE_SUPABASE_URL
        if (location.origin !== expectedOrigin) {
          if (expectedOrigin === 'http://localhost:8787') return location.replace(expectedOrigin+'/auth')
          return deny('Unexpected sign-in address.')
        }
        const {data:{session}, error}=await auth.getSession()
        if (!active || current !== sequence) return
        if(error || !session) return deny('Sign in with your Google account.')
        const lights = import.meta.env.VITE_LAMP_TEST === 'lights'
        const loadProfile = () => supabase.from('profiles').select('*').eq('user_id',session.user.id).maybeSingle()
        let {data:profile,error:problem}=await loadProfile()
        if(problem) throw problem
        if(live && !profile && active && current===sequence) {
          const claim=await guestRequest('claim_guest')
          if(await claim.json()===true) profile=(await loadProfile()).data
        }
        if (!active || current !== sequence) return
        const tier = lights ? (profile as {access_tier?:string} | null)?.access_tier : 'admin'
        const member = tier==='guest' || tier==='household'
        const end = profile?.access_expires_at ? Date.parse(profile.access_expires_at) : Infinity
        if (!profile?.approved || (!member && tier!=='admin') || !(end > Date.now()) ||
            (tier==='guest' && !Number.isFinite(end))) {
          return deny('Access is pending, expired or revoked. Contact the owner or sign in with another account.')
        }
        if (!member) {
          const {data,error:problem}=await supabase.from('devices').select('id')
          if (!active || current !== sequence) return
          const expected = Number(import.meta.env.VITE_PREVIEW_DEVICE_COUNT)
          if(problem || !Number.isSafeInteger(expected) || expected < 1 || data?.length !== expected)
            return deny('Could not verify the configured devices.')
        }
        if(location.pathname==='/auth') history.replaceState(null,'','/devices')
        setAccess({id:session.user.id,member})
        if(member || live) timer=setTimeout(check,Math.max(0,Math.min(30000,end-Date.now())))
      } catch {
        if(active && current===sequence) deny(live ? 'Unable to verify access. Try again.' : 'Unable to reach the private preview.')
      }
    }
    const {data:{subscription}}=auth.onAuthStateChange((event,session)=>{
      if(event==='SIGNED_OUT' || !session){
        ++sequence
        clearTimeout(timer)
        deny('Sign in with your Google account.')
      } else if(event==='SIGNED_IN'){
        setAccess(old=>old?.id===session.user.id ? old : null)
        clearTimeout(timer)
        timer=setTimeout(check,0)
      }
    })
    void check()
    window.addEventListener('focus',check)
    return ()=>{active=false;clearTimeout(timer);subscription.unsubscribe();window.removeEventListener('focus',check)}
  },[])
  if(access && live) return <MemberAccess.Provider value={access.member}><App user={access.id} key={access.id+String(access.member)}/></MemberAccess.Provider>
  if(access)return <MemberAccess.Provider value={access.member}><App key={access.id+String(access.member)}/><div className="fixed bottom-20 md:bottom-3 right-3 bg-primary text-primary-foreground text-xs px-3 py-2 rounded-md pointer-events-none z-50">{import.meta.env.VITE_LAMP_TEST === "lights" ? "HP preview · Lights only" : import.meta.env.VITE_LAMP_TEST === "yes" ? "HP preview · Pilot lamp test only" : "HP preview · Read only · Controls off"}</div></MemberAccess.Provider>
  return <main className="min-h-screen grid place-items-center bg-background"><section className="bg-card p-8 rounded-xl border max-w-sm space-y-5">
    {!live && <strong className="text-primary text-sm">PRIVATE HP PREVIEW</strong>}<h1 className="text-3xl font-bold">Cottage Control</h1>
    <p role="status">{status}</p>
    <button onClick={()=>location.reload()}>Check access again</button>
    <button className="w-full rounded-md bg-primary text-primary-foreground p-3" onClick={async()=>{
      const {error}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+'/auth',queryParams:{prompt:'select_account'}}})
      if(error)setStatus('Could not start Google sign-in.')
    }}>Sign in with Google</button>{!live && <small className="block">Only explicitly enabled controls are available. Automations are disabled.</small>}
  </section></main>
}

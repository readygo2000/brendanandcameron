import { useEffect, useState } from 'react'
import { supabase } from './integrations/supabase/client'
import App from './App'

export default function Review(){
  const [status,setStatus]=useState('Checking your private preview…')
  const [ready,setReady]=useState(false)
  useEffect(()=>{
    const auth=supabase.auth
    const {data:{subscription}}=auth.onAuthStateChange(event=>{
      if(event==='SIGNED_OUT'){setReady(false);setStatus('Sign in to inspect your imported data.')}
    })
    async function check(){
      if(location.hostname!=='localhost')return location.replace('http://localhost:8787/auth')
      const {data:{session},error}=await auth.getSession()
      if(error||!session){setStatus('Sign in to inspect your imported data.');return}
      const {data,error:problem}=await supabase.from('devices').select('id')
      const expected = Number(import.meta.env.VITE_PREVIEW_DEVICE_COUNT)
      if(problem || !Number.isSafeInteger(expected) || expected < 1 || data?.length !== expected){setStatus('Could not verify access to the configured devices. Check your admin account.');return}
      if(location.pathname==='/auth')history.replaceState(null,'','/devices')
      setReady(true)
    }
    check().catch(()=>setStatus('Unable to reach the private preview.'))
    return ()=>subscription.unsubscribe()
  },[])
  if(ready)return <><App/><div className="fixed bottom-20 md:bottom-3 right-3 bg-primary text-primary-foreground text-xs px-3 py-2 rounded-md pointer-events-none z-50">{import.meta.env.VITE_LAMP_TEST === "lights" ? "HP preview · Lights only" : import.meta.env.VITE_LAMP_TEST === "yes" ? "HP preview · Pilot lamp test only" : "HP preview · Read only · Controls off"}</div></>
  return <main className="min-h-screen grid place-items-center bg-background"><section className="bg-card p-8 rounded-xl border max-w-sm space-y-5">
    <strong className="text-primary text-sm">PRIVATE HP PREVIEW</strong><h1 className="text-3xl font-bold">Cottage Control</h1>
    <p role="status">{status}</p>
    <button className="w-full rounded-md bg-primary text-primary-foreground p-3" onClick={async()=>{
      const {error}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+'/auth',queryParams:{prompt:'select_account'}}})
      if(error)setStatus('Could not start Google sign-in.')
    }}>Sign in with Google</button><small className="block">Only explicitly enabled controls are available. Automations are disabled.</small>
  </section></main>
}

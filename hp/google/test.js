import {createClient} from '@supabase/supabase-js'
const status=document.querySelector('p'),button=document.querySelector('button')
async function start(){
 if(location.origin!=='http://localhost:8787'){status.textContent='Open http://localhost:8787/auth to test Google sign-in.';return}
 const client=createClient(location.origin,'COTTAGE_STAGE_ANON_PLACEHOLDER',{auth:{flowType:'pkce',storage:sessionStorage,storageKey:'cottage-google-test',detectSessionInUrl:false,autoRefreshToken:false}})
 const auth=client.auth
 const url=new URL(location.href)
 history.replaceState(null,'','/auth')
 if(url.searchParams.has('error')||url.hash.includes('error='))throw Error()
 const code=url.searchParams.get('code')
 if(code){const {error}=await auth.exchangeCodeForSession(code);if(error)throw error}
 const {data:{session}}=await auth.getSession()
 if(session){
   const {data:{user},error}=await auth.getUser()
   if(error||!user?.email_confirmed_at||!user.identities?.some(i=>i.provider==='google'))throw Error()
   status.textContent='Google sign-in verified. Signed in as '+user.email+'.'
   button.textContent='Sign out'
   button.onclick=async()=>{await auth.signOut({scope:'local'});location.reload()}
 }else{
   status.textContent='Use your Google test account to verify sign-in on the HP.'
   button.onclick=async()=>{button.disabled=true;const {error}=await auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+'/auth'}});if(error)fail()}
 }
 button.hidden=false
}
function fail(){status.textContent='Could not verify Google sign-in. Check the test account and try again.';button.hidden=false;button.disabled=false;button.textContent='Try again';button.onclick=()=>{for(const k of Object.keys(sessionStorage))if(k.startsWith('cottage-google-test'))sessionStorage.removeItem(k);location.replace('/auth')}}
start().catch(fail)

"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole, ShieldCheck } from "lucide-react";
import { api, messageOf } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export function RiderPasswordChangeExperience() {
  const auth=useAuth(); const router=useRouter(); const [current,setCurrent]=useState(""); const [next,setNext]=useState(""); const [confirm,setConfirm]=useState(""); const [error,setError]=useState(""); const [busy,setBusy]=useState(false);
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setError("");if(next!==confirm){setError("The new passwords do not match.");return;}if(next.length<10 || next.toLowerCase()===next || next.toUpperCase()===next || !/\d/.test(next)){setError("Use at least 10 characters with uppercase and lowercase letters and at least one digit.");return;}setBusy(true);try{await api("/auth/change-password",{method:"POST",body:JSON.stringify({current_password:current,new_password:next})});auth.markPasswordChanged();router.replace("/rider");}catch(e){setError(messageOf(e));}finally{setBusy(false);}};
  if(!auth.ready)return <main className="container"><div className="empty-state">Checking session…</div></main>;
  if(auth.role!=="rider")return <main className="container"><div className="notice">Please sign in with your rider account to continue.</div><Link href="/rider/login" className="gold-button">Rider sign in</Link></main>;
  return <main className="container" style={{maxWidth:520,paddingTop:30}}><div className="panel"><div style={{textAlign:"center",marginBottom:20}}><div className="scan-disc" style={{margin:"0 auto 14px"}}><LockKeyhole size={30}/></div><h1 style={{fontFamily:"Georgia,serif",margin:0}}>Secure your rider account</h1><p className="muted">Your administrator created or reset this account. Change the temporary password before using delivery tools.</p><span className="status-pill"><ShieldCheck size={13}/> Required account step</span></div><form className="portal-list" onSubmit={submit}><div className="field"><label>Current temporary password</label><input type="password" autoComplete="current-password" value={current} onChange={e=>setCurrent(e.target.value)} required/></div><div className="field"><label>New password</label><input type="password" autoComplete="new-password" value={next} onChange={e=>setNext(e.target.value)} required/></div><div className="field"><label>Confirm new password</label><input type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} required/></div>{error&&<div className="error-box">{error}</div>}<button className="gold-button" disabled={busy}>{busy?"Updating securely…":"Change password and continue"}</button></form></div></main>;
}

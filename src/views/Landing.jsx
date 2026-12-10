// src/views/Landing.jsx
// Extraído tras el fix del ReferenceError post-Fase 4 (Sentry LABASKETNETA-7, 2026-09-15).
import { useT, locale } from "../lib/i18n";

function Landing({onEnter,players,equipos,ligas,coaches,tempCoach,palmares,regExtra}){
  const t = useT();
  return(
    <div style={{minHeight:"100vh",background:"linear-gradient(135deg,#0f172a 0%,#1e293b 60%,#0f172a 100%)",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"system-ui,sans-serif",padding:"20px"}}>
      <div style={{maxWidth:"560px",width:"100%",textAlign:"center"}}>
        <div style={{marginBottom:"28px"}}>
          <img src="/icon-home.png" alt="La Basketneta" style={{height:"120px",objectFit:"contain"}}/>
        </div>
        <div style={{fontSize:"14px",color:"var(--fx-muted2)",marginBottom:"36px",fontWeight:500}}>{t("landing.tagline")}</div>
        {players&&<div style={{background:"rgba(255,255,255,0.04)",borderRadius:"14px",padding:"16px 20px",marginBottom:"16px",border:"1px solid rgba(255,255,255,0.07)"}}>
          <div style={{fontWeight:700,fontSize:"12px",color:"var(--fx-muted2)",marginBottom:"12px",textTransform:"uppercase",letterSpacing:"0.5px"}}>{t("landing.stats_title")}</div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:"8px"}}>
            {[
              [<svg key="j" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>,(players||[]).length,t("landing.stats.jugadoras")],
              [<svg key="e" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 21h18M5 21V7l7-4 7 4v14M10 9h4M10 13h4M10 17h4"/></svg>,(equipos||[]).length,t("landing.stats.equipos")],
              [<svg key="l" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM4 5h3v3a3 3 0 0 1-3-3zM20 5h-3v3a3 3 0 0 0 3-3z"/></svg>,(ligas||[]).length,t("landing.stats.ligas")],
              [<svg key="r" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/></svg>,((players||[]).length+(equipos||[]).length+(ligas||[]).length+(coaches||[]).length+(tempCoach||[]).length+(palmares||[]).length+(regExtra||0)).toLocaleString(locale()),t("landing.stats.registros")]
            ].map(([icon,val,label])=>(
              <div key={label} style={{textAlign:"center",padding:"8px 4px"}}>
                <div style={{color:"var(--fx-brand2)",display:"flex",justifyContent:"center",marginBottom:"2px"}}>{icon}</div>
                <div style={{fontSize:"18px",fontWeight:800,color:"#f1f5f9"}}>{typeof val==="number"?val.toLocaleString(locale()):val}</div>
                <div style={{fontSize:"12px",color:"var(--fx-muted)"}}>{label}</div>
              </div>
            ))}
          </div>
        </div>}
        <div style={{background:"rgba(255,255,255,0.04)",borderRadius:"14px",padding:"16px 20px",marginBottom:"24px",border:"1px solid rgba(255,255,255,0.07)",textAlign:"left"}}>
          <div style={{fontWeight:700,fontSize:"12px",color:"var(--fx-muted2)",marginBottom:"8px",textTransform:"uppercase",letterSpacing:"0.5px"}}>{t("landing.legal_title")}</div>
          <p style={{fontSize:"12px",color:"var(--fx-muted)",lineHeight:"1.6",margin:0}}>
            {(()=>{const raw=t("landing.legal_body",{mail:"__MAIL__"});const [a,b]=raw.split("__MAIL__");return<>{a}<span style={{color:"#9333ea",fontWeight:600}}>labasketneta@gmail.com</span>{b}</>;})()}
          </p>
        </div>
        <button onClick={onEnter}
          style={{background:"#9333ea",color:"#fff",border:"none",borderRadius:"14px",padding:"14px 40px",fontSize:"15px",fontWeight:800,cursor:"pointer",width:"100%",letterSpacing:"0.3px",transition:"all 0.15s"}}
          onMouseEnter={e=>e.currentTarget.style.background="#7c3aed"}
          onMouseLeave={e=>e.currentTarget.style.background="#9333ea"}>
          {t("landing.enter")}
        </button>
        <div style={{fontSize:"12px",color:"var(--fx-label)",marginTop:"12px"}}>
          {t("landing.accept")}
        </div>
      </div>
    </div>
  );
}

export default Landing;

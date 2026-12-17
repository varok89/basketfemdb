// src/views/Landing.jsx
// Extraído tras el fix del ReferenceError post-Fase 4 (Sentry LABASKETNETA-7, 2026-09-15).
import { useT, locale } from "../lib/i18n";

function Landing({onEnter,players,equipos,ligas,coaches,tempCoach,palmares,regExtra}){
  const t = useT();
  const icons={
    j:<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>,
    e:<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 21h18M5 21V7l7-4 7 4v14M10 9h4M10 13h4M10 17h4"/></svg>,
    l:<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM4 5h3v3a3 3 0 0 1-3-3zM20 5h-3v3a3 3 0 0 0 3-3z"/></svg>,
    r:<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/></svg>
  };
  const totalReg=(players||[]).length+(equipos||[]).length+(ligas||[]).length+(coaches||[]).length+(tempCoach||[]).length+(palmares||[]).length+(regExtra||0);
  const stats=[
    [icons.j,(players||[]).length,t("landing.stats.jugadoras")],
    [icons.e,(equipos||[]).length,t("landing.stats.equipos")],
    [icons.l,(ligas||[]).length,t("landing.stats.ligas")],
    [icons.r,totalReg.toLocaleString(locale()),t("landing.stats.registros")]
  ];
  const alreadyAccepted=(()=>{try{return !!localStorage.getItem("bfdb_accepted");}catch{return false;}})();
  return(
    <div className="lb-landing">
      {alreadyAccepted&&<button type="button" onClick={onEnter} aria-label="Cerrar" title="Cerrar" style={{position:"fixed",top:"16px",right:"16px",zIndex:10,background:"rgba(255,255,255,0.12)",color:"#fff",border:"1.5px solid rgba(255,255,255,0.3)",borderRadius:"50%",width:"36px",height:"36px",fontSize:"18px",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",lineHeight:1}}>✕</button>}
      <div className="lb-landing__inner">
        <div className="lb-landing__logo"><img src="/icon-home.png" alt="La Basketneta"/></div>
        <div className="lb-landing__tagline">{t("landing.tagline")}</div>
        {players&&<div className="lb-landing__card">
          <div className="lb-landing__card-title">{t("landing.stats_title")}</div>
          <div className="lb-landing__stats-grid">
            {stats.map(([icon,val,label])=>(
              <div key={label} className="lb-landing__stat">
                <div className="lb-landing__stat-icon">{icon}</div>
                <div className="lb-landing__stat-value">{typeof val==="number"?val.toLocaleString(locale()):val}</div>
                <div className="lb-landing__stat-label">{label}</div>
              </div>
            ))}
          </div>
        </div>}
        <div className="lb-landing__card lb-landing__card--legal">
          <div className="lb-landing__card-title">{t("landing.legal_title")}</div>
          <p className="lb-landing__legal-body">
            {(()=>{const raw=t("landing.legal_body",{mail:"__MAIL__"});const [a,b]=raw.split("__MAIL__");return<>{a}<span className="lb-landing__mail">labasketneta@gmail.com</span>{b}</>;})()}
          </p>
        </div>
        <button className="lb-landing__enter" onClick={onEnter}>{t("landing.enter")}</button>
        <div className="lb-landing__accept">{t("landing.accept")}</div>
      </div>
    </div>
  );
}

export default Landing;

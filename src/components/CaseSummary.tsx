import { useEffect, useState } from "react";
import { tidySummary } from "./explorer/caseFacts.js";

const translations = new Map([
  ["Die Volksbank BRAWO eG mit Sitz in Wolfsburg muss sicherstellen, dass die Geschäftsorganisation ordnungsgemäß ist. Das hat die Finanzaufsicht Bafin angeordnet.",
    "BaFin ordered Volksbank BRAWO eG, based in Wolfsburg, to ensure that its business is properly organised."],
]);

// Only translate locally, with the source preserved. Do not send summary text to an external service.
type LocalTranslator = {
  availability(pair: {sourceLanguage:string;targetLanguage:string}): Promise<string>;
  create(pair: {sourceLanguage:string;targetLanguage:string}): Promise<{translate(text:string):Promise<string>;destroy():void}>;
};
const languages: Record<string,string> = {BaFin:"de", BDI:"it", CONSOB:"it", CNBV:"es", CMF:"es", CNMV:"es", CVM:"pt", BCB:"pt", CMVM:"pt", AMF:"fr", ACPR:"fr", FISE:"sv"};
export function CaseSummary({text, regulator}:{text:string;regulator:string}) {
  return <Summary key={regulator+text} text={tidySummary(text)} regulator={regulator}/>;
}
function Summary({text,regulator}:{text:string;regulator:string}) {
  const english = translations.get(text);
  const [result,setResult] = useState(english);
  const [state,setState] = useState("off");
  const sourceLanguage = languages[regulator];
  const api = (globalThis as typeof globalThis & {Translator?:LocalTranslator}).Translator;
  useEffect(()=>{
    if(!api || !sourceLanguage || english) return;
    let active = true;
    api.availability({sourceLanguage,targetLanguage:"en"}).then(status=>{
      if(active && (status==="available" || status==="downloadable")) setState(status);
    }).catch(()=>{});
    return ()=>{active=false};
  },[api,sourceLanguage,english]);
  async function translate() {
    if(!api) return;
    setState("busy");
    try {
      const translator=await api.create({sourceLanguage,targetLanguage:"en"});
      try { setResult(await translator.translate(text)); }
      finally { translator.destroy(); }
      setState("off");
    } catch { setState("failed"); }
  }
  if (result) return <>
    <p lang="en">{result}</p>
    <small>{english ? "English translation" : "Automatic translation"} · Refer to the original for precise wording.</small>
    <details><summary style={{cursor:"pointer"}}>View original text</summary><p>{text}</p></details>
  </>;
  return <>
    <p>{text || "No summary is available."}</p>
    {state!=="off" && <button className="workspace-button" type="button" disabled={state==="busy"} onClick={translate}>
      {state==="busy"?"Translating…":state==="failed"?"Translation unavailable · Retry":state==="downloadable"?"Download language pack and translate to English":"Translate to English"}
    </button>}
  </>;
}

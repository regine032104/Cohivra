/** Applies the saved choice before the first paint, so the page never flashes the wrong colors. */
export const themeScript = `try{var t=JSON.parse(localStorage.getItem("cohivra.theme")||"{}"),d=document.documentElement;if(t.mode!=="system")d.dataset.theme=t.mode==="dark"?"dark":"light";d.dataset.accent=t.accent && (t.accent!=="green" || t.version===2) ? String(t.accent) : "mono"}catch(e){}`;


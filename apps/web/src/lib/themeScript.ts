/** Applies the saved choice before the first paint, so the page never flashes the wrong colors. */
export const themeScript = `try{var t=JSON.parse(localStorage.getItem("cohivra.theme")||"{}"),d=document.documentElement;if(t.mode!=="system")d.dataset.theme=t.mode==="dark"?"dark":"light";if(t.accent)d.dataset.accent=String(t.accent)}catch(e){}`;


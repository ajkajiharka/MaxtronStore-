/* Sakelar cair dari Saverly */
document.documentElement.dataset.mapped='false';
document.documentElement.dataset.bounce='true';
export function LT(on,attr=''){return `<button type="button" class="liquid-toggle" aria-label="Sakelar" aria-pressed="${!!on}" ${attr}><div class="knockout"><div class="indicator indicator--masked"><div class="mask"></div></div></div><div class="indicator__liquid"><div class="shadow"></div><div class="wrapper"><div class="liquids"><div class="liquid__shadow"></div><div class="liquid__track"></div></div></div><div class="cover"></div></div></button>`}
export function bindLT(b,cb){
  let x0=null,moved=false,on=b.getAttribute('aria-pressed')==='true';
  const set=v=>b.style.setProperty('--complete',v), get=()=>+b.style.getPropertyValue('--complete');
  const act=v=>{b.dataset.active=b.dataset.pressed=v};
  const go=next=>{const from=get(),to=next?100:0,t0=performance.now(),changed=next!==on;on=next;act(true);
    const f=t=>{const k=Math.max(0,Math.min(1,(t-t0)/220));set(from+(to-from)*k);if(k<1)requestAnimationFrame(f);else setTimeout(()=>{b.setAttribute('aria-pressed',on);act(false)},120)};
    requestAnimationFrame(f);if(changed)cb(on)};
  set(on?100:0);
  b.onpointerdown=e=>{x0=e.clientX;moved=false;b.setPointerCapture(e.pointerId);act(true)};
  b.onpointermove=e=>{if(x0===null)return;const dx=e.clientX-x0;if(Math.abs(dx)>4)moved=true;if(moved)set(Math.max(0,Math.min(100,(on?100:0)+dx/(b.getBoundingClientRect().width*.45)*100)))};
  b.onpointerup=()=>{if(x0===null)return;x0=null;go(moved?get()>=50:!on)};
  b.onpointercancel=()=>{x0=null;go(on)};
  b.onclick=e=>{if(e.detail===0)go(!on)};
}


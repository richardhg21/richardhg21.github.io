const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const demoData = [
  [0,0.000],[1,0.000],[2,0.390],[3,0.840],[4,1.290],[5,1.630],[6,1.960],[7,2.300],
  [8,2.530],[9,2.750],[10,2.970],[11,3.140],[12,3.310],[13,3.480],[14,3.650],[15,3.760],
  [16,3.870],[17,3.930],[18,3.980],[19,4.040],[20,4.150],[21,4.210],[22,4.270],[23,4.320],
  [24,4.380],[25,4.430],[30,4.550],[40,4.710],[59,4.830],[122,4.830]
].map(([t,v])=>({t,v}));

let state = { data: structuredClone(demoData), rk4: [], mode: 'charge', isDemo: true };

function num(id, fallback=0){ const v=parseFloat($(id).value); return Number.isFinite(v)?v:fallback; }
function tau(){ return num('#resistance',10)*num('#capacitance',1000)*0.001; }
function finalVoltage(){
  const source=num('#sourceVoltage',5);
  const maxData=Math.max(...state.data.map(p=>p.v),0);
  return state.isDemo && maxData>0 ? maxData : source;
}
function modelVoltage(t){
  const T=Math.max(tau(),1e-9), vf=finalVoltage();
  if(state.mode==='discharge') return vf*Math.exp(-t/T);
  return vf*(1-Math.exp(-t/T));
}
function derivativeModel(t){
  const T=Math.max(tau(),1e-9), vf=finalVoltage();
  return state.mode==='discharge' ? -(vf/T)*Math.exp(-t/T) : (vf/T)*Math.exp(-t/T);
}
function format(v,d=3){ return Number.isFinite(v)?v.toFixed(d):'—'; }
function toast(msg){ const el=$('#toast'); el.textContent=msg; el.classList.add('show'); clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove('show'),2600); }

function updateStats(){
  const T=tau(), vf=finalVoltage(), target=num('#targetVoltage',4);
  $('#tauStat').textContent=`${format(T,2)} s`;
  $('#tauResult').textContent=`τ = ${format(T,3)} s`;
  $('#maxVoltageStat').textContent=`${format(vf,2)} V`;
  let targetTime=NaN;
  if(state.mode==='charge' && target>0 && target<vf) targetTime=-T*Math.log(1-target/vf);
  if(state.mode==='discharge' && target>0 && target<=vf) targetTime=-T*Math.log(target/vf);
  $('#targetTimeStat').textContent=Number.isFinite(targetTime)?`${format(targetTime,2)} s`:'—';
  $('#formulaTitle').textContent=state.mode==='charge'?'Ecuación de carga':'Ecuación de descarga';
  $('#formulaDisplay').innerHTML=state.mode==='charge'?'V<sub>C</sub>(t) = V<sub>∞</sub>(1 − e<sup>−t/τ</sup>)':'V<sub>C</sub>(t) = V<sub>0</sub>e<sup>−t/τ</sup>';
}

function renderTable(){
  const body=$('#dataTableBody'); body.innerHTML='';
  state.data.sort((a,b)=>a.t-b.t).forEach((p,i)=>{
    const model=modelVoltage(p.t), err=p.v!==0?Math.abs((p.v-model)/p.v)*100:0;
    const tr=document.createElement('tr');
    tr.innerHTML=`<td>${i+1}</td><td><input data-i="${i}" data-k="t" type="number" step="0.1" value="${p.t}"></td><td><input data-i="${i}" data-k="v" type="number" step="0.001" value="${p.v.toFixed(3)}"></td><td>${format(model,3)}</td><td>${format(err,2)}</td><td><button class="remove-row" data-remove="${i}" aria-label="Eliminar fila">×</button></td>`;
    body.appendChild(tr);
  });
  body.querySelectorAll('input').forEach(inp=>inp.addEventListener('change',e=>{
    const i=+e.target.dataset.i, k=e.target.dataset.k, v=parseFloat(e.target.value);
    if(Number.isFinite(v)){ state.data[i][k]=v; state.isDemo=false; renderAll(); }
  }));
  body.querySelectorAll('[data-remove]').forEach(btn=>btn.addEventListener('click',()=>{
    state.data.splice(+btn.dataset.remove,1); state.isDemo=false; renderAll();
  }));
}

function svgEl(name,attrs={}){ const e=document.createElementNS('http://www.w3.org/2000/svg',name); Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,v)); return e; }
function drawChart(){
  const svg=$('#mainChart'); svg.innerHTML='';
  const W=900,H=430,m={l:64,r:26,t:24,b:52};
  const maxT=Math.max(10,...state.data.map(p=>p.t),...state.rk4.map(p=>p.t));
  const maxV=Math.max(num('#sourceVoltage',5),finalVoltage(),...state.data.map(p=>p.v),1)*1.08;
  const x=t=>m.l+(t/maxT)*(W-m.l-m.r), y=v=>H-m.b-(v/maxV)*(H-m.t-m.b);
  for(let i=0;i<=5;i++){
    const yy=m.t+i*(H-m.t-m.b)/5, vv=maxV*(1-i/5);
    svg.append(svgEl('line',{x1:m.l,y1:yy,x2:W-m.r,y2:yy,stroke:'rgba(148,169,186,.16)','stroke-width':1}));
    const tx=svgEl('text',{x:m.l-12,y:yy+4,'text-anchor':'end',fill:'currentColor','font-size':12,opacity:.65}); tx.textContent=vv.toFixed(1); svg.append(tx);
  }
  for(let i=0;i<=6;i++){
    const xx=m.l+i*(W-m.l-m.r)/6, tt=maxT*i/6;
    svg.append(svgEl('line',{x1:xx,y1:m.t,x2:xx,y2:H-m.b,stroke:'rgba(148,169,186,.10)','stroke-width':1}));
    const tx=svgEl('text',{x:xx,y:H-20,'text-anchor':'middle',fill:'currentColor','font-size':12,opacity:.65}); tx.textContent=tt.toFixed(0); svg.append(tx);
  }
  const xlab=svgEl('text',{x:W/2,y:H-3,'text-anchor':'middle',fill:'currentColor','font-size':13,opacity:.75});xlab.textContent='Tiempo (s)';svg.append(xlab);
  const ylab=svgEl('text',{x:18,y:H/2,transform:`rotate(-90 18 ${H/2})`,'text-anchor':'middle',fill:'currentColor','font-size':13,opacity:.75});ylab.textContent='Voltaje (V)';svg.append(ylab);
  const modelPts=[]; for(let i=0;i<=220;i++){const t=maxT*i/220;modelPts.push(`${x(t)},${y(modelVoltage(t))}`)}
  svg.append(svgEl('polyline',{points:modelPts.join(' '),fill:'none',stroke:'var(--accent2)','stroke-width':4,'stroke-linecap':'round','stroke-linejoin':'round',opacity:.9}));
  if(state.rk4.length){ svg.append(svgEl('polyline',{points:state.rk4.map(p=>`${x(p.t)},${y(p.v)}`).join(' '),fill:'none',stroke:'#f0bd54','stroke-width':2.5,'stroke-dasharray':'7 6'})); }
  const exp=svgEl('polyline',{points:state.data.map(p=>`${x(p.t)},${y(p.v)}`).join(' '),fill:'none',stroke:'var(--accent)','stroke-width':2.5,opacity:.76}); svg.append(exp);
  state.data.forEach((p,i)=>{ const c=svgEl('circle',{cx:x(p.t),cy:y(p.v),r:4.5,fill:'var(--accent)',stroke:'var(--bg)','stroke-width':2,'data-index':i}); svg.append(c); });
  svg.onmousemove=(ev)=>{
    const rect=svg.getBoundingClientRect(), mx=(ev.clientX-rect.left)*(W/rect.width);
    const nearest=state.data.reduce((a,p)=>Math.abs(x(p.t)-mx)<Math.abs(x(a.t)-mx)?p:a,state.data[0]);
    if(!nearest)return; const tip=$('#chartTooltip'); tip.hidden=false; tip.innerHTML=`t = <b>${format(nearest.t,1)} s</b><br>V exp. = <b>${format(nearest.v,3)} V</b><br>Modelo = <b>${format(modelVoltage(nearest.t),3)} V</b>`; tip.style.left=`${Math.min(ev.clientX-rect.left+14,rect.width-155)}px`; tip.style.top=`${Math.max(ev.clientY-rect.top-58,5)}px`;
  };
  svg.onmouseleave=()=>$('#chartTooltip').hidden=true;
}

function runRK4(end=num('#rkEnd',60),h=num('#rkStep',.5)){
  end=Math.max(.1,end);h=Math.max(.001,h);const T=Math.max(tau(),1e-9),vf=finalVoltage();
  const f=(v)=>state.mode==='charge'?(vf-v)/T:-v/T; let t=0,v=state.mode==='charge'?0:vf; const out=[{t,v}];
  while(t<end-1e-12){const step=Math.min(h,end-t),k1=f(v),k2=f(v+k1*step/2),k3=f(v+k2*step/2),k4=f(v+k3*step);v+=step*(k1+2*k2+2*k3+k4)/6;t+=step;out.push({t,v});if(out.length>20000)break}
  state.rk4=out; return out;
}
function newtonInterpolation(points,x){
  const n=points.length, coef=points.map(p=>p.v);
  for(let j=1;j<n;j++) for(let i=n-1;i>=j;i--) coef[i]=(coef[i]-coef[i-1])/(points[i].t-points[i-j].t);
  let value=coef[n-1]; for(let i=n-2;i>=0;i--) value=value*(x-points[i].t)+coef[i];
  return {value,coef};
}
function interpolation(){
  const x=num('#interpTime',25), n=Math.max(2,+$('#interpPoints').value);
  let candidates=state.data.filter(p=>Math.abs(p.t-x)>1e-9).sort((a,b)=>Math.abs(a.t-x)-Math.abs(b.t-x)).slice(0,n).sort((a,b)=>a.t-b.t);
  if(candidates.length<n){toast('No hay suficientes puntos.');return}
  const {value,coef}=newtonInterpolation(candidates,x), real=state.data.find(p=>Math.abs(p.t-x)<1e-9)?.v;
  const err=Number.isFinite(real)?Math.abs((real-value)/real)*100:NaN;
  $('#interpResult').innerHTML=`<span>Resultado</span><strong>V(${format(x,1)} s) ≈ ${format(value,4)} V</strong><p>Nodos: ${candidates.map(p=>`(${p.t}, ${p.v.toFixed(3)})`).join(' · ')}.<br>Diferencias divididas: ${coef.map(c=>format(c,6)).join(', ')}${Number.isFinite(err)?` · Error frente al dato registrado: ${format(err,2)} %`:''}.</p>`;
  $('#algorithmBox').innerHTML=`<strong>Newton — diferencias divididas</strong><code>P(x)=a₀+a₁(x−x₀)+a₂(x−x₀)(x−x₁)+…</code>`;
}
function newtonRoot(){
  const target=num('#targetVoltage',4),T=Math.max(tau(),1e-9),vf=finalVoltage();let t=Math.max(0,num('#initialGuess',15)),rows=[];
  if(target<=0 || target>=vf){toast('El voltaje objetivo debe estar entre 0 y el voltaje final.');return}
  for(let i=0;i<20;i++){
    const f=modelVoltage(t)-target,df=derivativeModel(t);if(Math.abs(df)<1e-12)break;const next=Math.max(0,t-f/df);rows.push([i+1,t,f,next]);if(Math.abs(next-t)<1e-9){t=next;break}t=next;
  }
  const exp=state.data.find(p=>p.v>=target)?.t,err=Number.isFinite(exp)?Math.abs((exp-t)/exp)*100:NaN;
  $('#rootResult').innerHTML=`<span>Resultado</span><strong>t ≈ ${format(t,3)} s</strong><p>${rows.map(r=>`i${r[0]}: ${format(r[1],3)} → ${format(r[3],3)}`).join(' · ')}${Number.isFinite(exp)?`.<br>Registro discreto: ${format(exp,2)} s · Error: ${format(err,2)} %`:''}</p>`;
  $('#algorithmBox').innerHTML=`<strong>Newton-Raphson</strong><code>tₙ₊₁ = tₙ − f(tₙ) / f′(tₙ)</code>`;
}
function derivativeCalc(){
  const t=num('#derivativeTime',25),h=Math.max(.001,num('#derivativeStep',1));
  const data=[...state.data].sort((a,b)=>a.t-b.t); const left=data.reduce((a,p)=>p.t<=t-h&&p.t>a.t?p:a,{t:-Infinity,v:0}); const right=data.reduce((a,p)=>p.t>=t+h&&p.t<a.t?p:a,{t:Infinity,v:0});
  let numeric=NaN;if(Number.isFinite(left.t)&&Number.isFinite(right.t)) numeric=(right.v-left.v)/(right.t-left.t); else numeric=(modelVoltage(t+h)-modelVoltage(t-h))/(2*h);
  const exact=derivativeModel(t),err=exact!==0?Math.abs((numeric-exact)/exact)*100:0;
  $('#derivativeResult').innerHTML=`<span>Resultado</span><strong>dV/dt ≈ ${format(numeric,5)} V/s</strong><p>Diferencia central. Modelo analítico: ${format(exact,5)} V/s · Error: ${format(err,2)} %.</p>`;
  $('#algorithmBox').innerHTML=`<strong>Diferencia central</strong><code>f′(t) ≈ [f(t+h) − f(t−h)] / 2h</code>`;
}
function integrate(){
  const a=num('#integrationStart',0),b=num('#integrationEnd',56);if(b<=a){toast('El tiempo final debe ser mayor.');return}
  const pts=[...state.data.filter(p=>p.t>=a&&p.t<=b),{t:a,v:modelVoltage(a)},{t:b,v:modelVoltage(b)}].sort((x,y)=>x.t-y.t).filter((p,i,arr)=>i===0||Math.abs(p.t-arr[i-1].t)>1e-9);
  let area=0;for(let i=1;i<pts.length;i++)area+=(pts[i].t-pts[i-1].t)*(pts[i].v+pts[i-1].v)/2;
  const C=num('#capacitance',1000)*1e-6,energy=.5*C*modelVoltage(b)**2;
  $('#integrationResult').innerHTML=`<span>Resultado</span><strong>∫V(t)dt ≈ ${format(area,4)} V·s</strong><p>Trapecio compuesto con ${pts.length} nodos. Energía almacenada al final: ${format(energy*1000,4)} mJ.</p>`;
  $('#algorithmBox').innerHTML=`<strong>Trapecio compuesto</strong><code>I ≈ Σ (tᵢ₊₁−tᵢ)(Vᵢ₊₁+Vᵢ)/2</code>`;
}
function renderAll(){ updateStats(); renderTable(); drawChart(); $('#datasetLabel').textContent=`Dataset: ${state.mode==='charge'?'carga':'descarga'} · ${state.data.length} mediciones`; $('#chartTitle').textContent=`Curva de ${state.mode==='charge'?'carga':'descarga'} del capacitor`; }
function loadDemo(){ state.data=structuredClone(demoData);state.isDemo=true;state.mode='charge';$('#analysisMode').value='charge';$('#sourceVoltage').value=5;$('#resistance').value=10;$('#capacitance').value=1000;runRK4();renderAll();interpolation();newtonRoot();toast('Datos experimentales del proyecto cargados.'); }
function downloadCSV(){ const rows=['tiempo_s,voltaje_V',...state.data.map(p=>`${p.t},${p.v}`)];const blob=new Blob([rows.join('\n')],{type:'text/csv'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='datos_circuito_RC.csv';a.click();URL.revokeObjectURL(a.href); }

$('#themeButton').onclick=()=>{document.body.classList.toggle('light');$('#themeButton').textContent=document.body.classList.contains('light')?'🌙':'☀️'};
$('#simulateButton').onclick=()=>{state.mode=$('#analysisMode').value;runRK4();renderAll();toast('Simulación actualizada.');};
$('#analysisMode').onchange=()=>{state.mode=$('#analysisMode').value;runRK4();renderAll();};
['#sourceVoltage','#resistance','#capacitance'].forEach(id=>$(id).addEventListener('change',()=>{state.isDemo=false;runRK4();renderAll()}));
$('#loadDemoButton').onclick=loadDemo;$('#loadDemoTop').onclick=loadDemo;
$('#addRowButton').onclick=()=>{const last=state.data.at(-1)||{t:0,v:0};state.data.push({t:last.t+1,v:last.v});state.isDemo=false;renderAll()};
$('#clearRowsButton').onclick=()=>{state.data=[];state.isDemo=false;renderAll()};
$('#openCsvButton').onclick=()=>$('#csvInput').click();
$('#csvInput').onchange=async e=>{const file=e.target.files[0];if(!file)return;const text=await file.text();const data=text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(l=>l.split(/[;,\s]+/).map(Number)).filter(r=>r.length>=2&&r.every(Number.isFinite)).map(([t,v])=>({t,v}));if(data.length<2){toast('No se encontraron datos válidos.');return}state.data=data;state.isDemo=false;runRK4();renderAll();toast(`${data.length} filas importadas.`)};
$('#downloadDataButton').onclick=downloadCSV;
$('#interpButton').onclick=interpolation;$('#rootButton').onclick=newtonRoot;$('#derivativeButton').onclick=derivativeCalc;$('#integrationButton').onclick=integrate;
$('#rkButton').onclick=()=>{const out=runRK4();renderAll();const last=out.at(-1),exact=modelVoltage(last.t);$('#rkResult').innerHTML=`<span>Resultado</span><strong>RK4: V(${format(last.t,1)} s) = ${format(last.v,5)} V</strong><p>Modelo analítico: ${format(exact,5)} V · Error absoluto: ${format(Math.abs(last.v-exact),7)} V · ${out.length} nodos.</p>`;$('#algorithmBox').innerHTML=`<strong>Runge-Kutta de cuarto orden</strong><code>Vₙ₊₁ = Vₙ + h(k₁+2k₂+2k₃+k₄)/6</code>`;};
$$('.tab').forEach(tab=>tab.onclick=()=>{$$('.tab').forEach(t=>t.classList.remove('active'));$$('.tab-content').forEach(c=>c.classList.remove('active'));tab.classList.add('active');$('#'+tab.dataset.tab).classList.add('active')});

runRK4();renderAll();interpolation();newtonRoot();

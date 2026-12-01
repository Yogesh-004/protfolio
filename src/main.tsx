import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { PROJECTS } from './projects';
import './style.css';


const journey = { progress: 0, x:0, y:0 };
const clamp = THREE.MathUtils.clamp;

function Sculpture({ still }: { still: boolean }) {
  const group = useRef<THREE.Group>(null!);
  const particles = useRef<THREE.Points>(null!);
  const glow=useRef<THREE.PointLight>(null!);
  const { camera, size, pointer } = useThree();
  const mobile = size.width < 900;
  const count = mobile ? 400 : 1000;
  const [positions, targets, seeds] = useMemo(() => {
    const p = new Float32Array(count * 3), t = new Float32Array(count * 3), s = new Float32Array(count);
    let seed = 47; const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < count; i++) {
      const theta = random() * Math.PI * 2, z = random() * 2 - 1, r = 2.1 + random() * 1.9;
      p.set([Math.sqrt(1-z*z)*Math.cos(theta)*r, z*r, Math.sqrt(1-z*z)*Math.sin(theta)*r], i*3);
      t.set([(random()-.5)*12, (random()-.5)*.55, (random()-.5)*.55], i*3); s[i] = random();
    }
    return [p, t, s];
  }, [count]);
  const initial = useMemo(() => positions.slice(), [positions]);
  useFrame((state, delta) => {
    const sections=['origin','work','profile','contact'].map(id=>document.getElementById(id)!);
    const anchor=window.scrollY+innerHeight*.25;
    let stage=0;
    for(let i=0;i<3;i++){const a=sections[i].offsetTop,b=sections[i+1].offsetTop;if(anchor>=a)stage=i+clamp((anchor-a)/Math.max(1,b-a),0,1);}
    const desired=stage/3;
    journey.progress = THREE.MathUtils.damp(journey.progress, desired, 5, Math.min(delta,.05));
    const p = still ? 0 : journey.progress;
    const transition = THREE.MathUtils.smoothstep(p, .15, .65);
    const close=THREE.MathUtils.smoothstep(p,.72,1);
    const time = still ? 0 : state.clock.elapsedTime;
    glow.current.intensity=18+transition*8+close*8;
    glow.current.color.setRGB(1,.83-transition*.2,.65-transition*.2);
    group.current.position.set(mobile ? 0 : 3.5, mobile ? -1.2 : .6, 0);
    group.current.rotation.set(.23 + (still ? 0 : journey.y*.06), time*.04 + p*.8 + (still ? 0 : journey.x*.09), -.18);
    group.current.scale.setScalar((mobile ? .28 : .65)*(1-transition*.35+close*.12));
    group.current.children.forEach((child, i) => { if(i < 7) {child.position.y = (i-3)*transition*(1-close)*.43;child.position.x=Math.sin(i*1.8)*transition*(1-close)*.5;} });
    camera.position.lerp(new THREE.Vector3(transition*1.1, transition*1.7, (mobile ? 12.5 : 9)-Math.sin(transition*Math.PI)*2.4), 1-Math.exp(-delta*5));
    camera.lookAt(0, 0, 0);
    const attr = particles.current.geometry.attributes.position;
    for(let i=0;i<count;i++) {
      const j=i*3;
      let x=THREE.MathUtils.lerp(initial[j], targets[j]+(still?0:Math.sin(time*.15+seeds[i]*6)*2),transition);
      let y=THREE.MathUtils.lerp(initial[j+1],targets[j+1]+Math.sin(time+seeds[i]*12)*.12,transition);
      const z=THREE.MathUtils.lerp(initial[j+2],targets[j+2],transition);
      if(!still) { const dx=x-pointer.x*5, dy=y-pointer.y*3, d=dx*dx+dy*dy; const f=Math.exp(-d*1.7)*.22; x+=dx*f; y+=dy*f; }
      attr.setXYZ(i,x,y,z);
    }
    attr.needsUpdate=true;
    particles.current.rotation.y = still ? 0 : Math.sin(time*.08)*.15*(1-transition);
  });
  return <>
    <ambientLight intensity={.25}/><directionalLight position={[-4,5,3]} intensity={5} color="#e5edff"/><directionalLight position={[5,-2,1]} intensity={3} color="#df9f50"/><pointLight ref={glow} position={[0,0,3]} intensity={24} color="#d0d9e7"/>
    <group ref={group}>
      {Array.from({length:7},(_,i)=><mesh key={i} rotation={[i*.41,i*.62,i*.19]}>
        <torusGeometry args={[1.15+i*.105,.065+(i%3)*.025,12,128]}/><meshStandardMaterial color={i===3?'#a66c2f':'#bec3c9'} metalness={.85} roughness={.23}/>
      </mesh>)}
      <mesh><icosahedronGeometry args={[.92,1]}/><meshStandardMaterial color="#676c73" metalness={.9} roughness={.27} flatShading/></mesh>
      <mesh scale={1.015}><icosahedronGeometry args={[.92,1]}/><meshBasicMaterial color="#d5a263" wireframe transparent opacity={.4}/></mesh>
    </group>
    <points ref={particles}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions,3]}/></bufferGeometry>
      <shaderMaterial transparent depthWrite={false} blending={THREE.AdditiveBlending} uniforms={{pixelRatio:{value:Math.min(devicePixelRatio,1.5)}}} vertexShader={`uniform float pixelRatio; varying float depth; void main(){vec4 mv=modelViewMatrix*vec4(position,1.); depth=clamp((position.z+4.)/8.,.25,1.);gl_PointSize=clamp(20./-mv.z,1.,4.)*pixelRatio;gl_Position=projectionMatrix*mv;}`} fragmentShader={`varying float depth; void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(mix(vec3(.48,.55,.65),vec3(.89,.64,.34),depth),(.5-d)*1.5);}`}/>
    </points>
  </>;
}

class SceneBoundary extends React.Component<{children:React.ReactNode,onFail:()=>void},{failed:boolean}> {
  state={failed:false}; static getDerivedStateFromError(){return {failed:true};}
  componentDidCatch(){this.props.onFail();} render(){return this.state.failed?null:this.props.children;}
}
const projects=PROJECTS.slice(0,5);
const asset=(url:string)=>url.startsWith('assets/')?'/original/'+url:url;
function Demo({id}:{id:string}){
 const [choice,setChoice]=useState(''); const [price,setPrice]=useState(100); const [review,setReview]=useState(false);
 if(id==='syncguard')return <div className="demo"><p className="eyebrow">TRY A RECONCILIATION</p><div className="record"><span>CRM · Acme Ltd</span><strong>Chennai</strong></div><div className="record"><span>ERP · Acme Limited</span><strong>Chennai, TN</strong></div><p>Same entity. Conflicting city fields.</p><div className="controls"><button onClick={()=>{setChoice('CRM');setReview(false)}} aria-pressed={choice==='CRM'}>Keep CRM</button><button onClick={()=>{setChoice('ERP');setReview(false)}} aria-pressed={choice==='ERP'}>Keep ERP</button><button disabled={!choice} onClick={()=>setReview(true)}>Preview sync</button></div><p role="status">{review?`Dry run: city → ${choice==='CRM'?'Chennai':'Chennai, TN'}. No records written.`:choice?`${choice} selected for human review.`:'Select the source you trust.'}</p><small>Illustrative records and local simulation. No backend writes.</small></div>;
 if(id==='pricing')return <div className="demo"><p className="eyebrow">EXPLORE A PRICING RULE</p><label htmlFor="price">Competitor price · ₹{price}</label><input id="price" type="range" min="60" max="160" value={price} onChange={e=>setPrice(+e.target.value)}/><div className="price-output"><span>Suggested price</span><strong>₹{Math.max(80,Math.round(price*.95))}</strong></div><p>{price*.95<80?'Margin floor applied.':'5% below the sample competitor price.'}</p><small>Illustrative rule: max(₹80 floor, 95% of competitor price). Not the internship model or employer data.</small></div>;
 if(id==='data-agent')return <div className="demo"><p className="eyebrow">ASK THE SAMPLE DATA</p><label htmlFor="query">Analytical question</label><select id="query" value={choice} onChange={e=>setChoice(e.target.value)}><option value="">Choose a question</option><option value="category">Show sales by category</option><option value="trend">How did sales change?</option></select><div className="bars">{(choice==='trend'?[42,59,76]:[82,54,31]).map((v,i)=><div key={i}><span>{choice==='trend'?['Jan','Feb','Mar'][i]:['Tech','Office','Furniture'][i]}</span><i style={{width:v+'%'}}/><b>{v}k</b></div>)}</div><p role="status">{choice==='trend'?'Sales grew from 42k to 76k across this sample quarter.':choice==='category'?'Tech leads this sample at 82k, followed by Office at 54k.':'Choose a question to inspect a prepared sample response.'}</p><small>Illustrative data and prepared responses. No live LLM inference.</small></div>;
 return <div className="demo"><p className="eyebrow">{id==='cortexhr'?'EXPLORE THE HR WORKFLOW':'EXPLORE THE ANALYTICS WORKFLOW'}</p><div className="controls">{(id==='cortexhr'?['Forecast','Explain','Monitor']:['Trends','Segments','Forecast']).map(x=><button key={x} aria-pressed={(choice||'Forecast')===x} onClick={()=>setChoice(x)}>{x}</button>)}</div><div className="workflow-output" role="status"><strong>{choice||'Forecast'}</strong><p>{id==='cortexhr'?({'Forecast':'Select a department, inspect six-month headcount forecasts and an 80% interval.','Explain':'Review SHAP explanations and model cards before acting on an output.','Monitor':'Inspect PSI and fairness checks. The archived live capture shows a drift alert.'}[choice||'Forecast']):({'Trends':'Inspect sales, profit, category and regional views in the documented Streamlit workflow.','Segments':'The source app groups customers into four KMeans clusters using sales, profit and quantity.','Forecast':'The source app uses Prophet to produce a 30-day forecast with intervals.'}[choice||'Forecast'])}</p></div><small>Interactive walkthrough of documented capabilities. Open the case study for authentic captures; no new model inference.</small></div>;
}
function Work(){
 const [index,setIndex]=useState(0);const touch=useRef(0); const p=projects[index];
 const pick=(i:number,focus=false)=>{const next=(i+5)%5;setIndex(next);if(focus)requestAnimationFrame(()=>document.getElementById('project-tab-'+next)?.focus());};
 return <section id="work" className="work section"><div className="section-head"><div><p className="eyebrow">SELECTED WORK</p><h2>Ideas, put into <em>practice.</em></h2></div><p>Five systems. Explore at your pace.</p></div><div className="project-tabs" role="tablist" aria-label="Selected projects" onKeyDown={e=>{if(['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){e.preventDefault();pick(e.key==='Home'?0:e.key==='End'?4:index+(e.key==='ArrowRight'?1:-1),true);}}}>{projects.map((p,i)=><button key={p.id} role="tab" id={'project-tab-'+i} aria-selected={i===index} aria-controls="project-panel" tabIndex={i===index?0:-1} onClick={()=>pick(i)}>{['CortexHR','SyncGuard','Data Analyst Agent','Sales Analytics','Aarviya Pricing'][i]}</button>)}</div><div id="project-panel" role="tabpanel" aria-labelledby={'project-tab-'+index} tabIndex={0} onTouchStart={e=>{touch.current=e.touches[0].clientX}} onTouchEnd={e=>{if((e.target as HTMLElement).closest('input,select,button,a,summary'))return;const dx=e.changedTouches[0].clientX-touch.current;if(Math.abs(dx)>70)pick(index+(dx<0?1:-1));}}><article key={p.id} className="project"><div className="project-copy"><p className="eyebrow">{p.category}</p><h3>{index===4?'Aarviya dynamic pricing':p.title}</h3><p>{p.summary}</p><div className="tags">{p.tags.map(x=><span key={x}>{x}</span>)}</div><div className="project-metrics">{p.metrics.slice(0,2).map(([n,l])=><div key={l}><strong>{n}</strong><span>{l}</span></div>)}</div><div className="links">{p.links.slice(0,2).map(([label,url])=><a key={url} href={asset(url)} target="_blank" rel="noreferrer">{label}</a>)}</div></div><Demo id={p.id}/><details className="case"><summary>Explore case study <span>Problem, architecture & evidence</span></summary><div className="case-body"><div><h4>The problem</h4><p>{p.problem}</p><h4>The implementation</h4><p>{p.approach}</p><h4>System flow</h4><ol>{p.flow.map(x=><li key={x}>{x}</li>)}</ol><p className="muted">{p.architectureNote}</p></div><div><h4>{p.exampleTitle}</h4><p>{p.example}</p>{p.image&&<figure><a href={asset(p.image)} target="_blank" rel="noreferrer"><img src={asset(p.image)} alt={p.imageAlt} loading="lazy"/></a><figcaption>{p.caption} Select image to enlarge.</figcaption></figure>}<h4>Results & evidence</h4><ul>{p.evidence.map(x=><li key={x}>{x}</li>)}</ul></div></div></details></article></div><div className="slider-footer"><span aria-live="polite">{index+1} / 5 · {p.label}</span><div className="controls"><button onClick={()=>pick(index-1)} aria-label="Previous project">Previous</button><button onClick={()=>pick(index+1)} aria-label="Next project">Next</button></div></div></section>;
}
function App(){
 const [reduced,setReduced]=useState(matchMedia('(prefers-reduced-motion: reduce)').matches);const paused=false;const [failed,setFailed]=useState(false);const [visible,setVisible]=useState(true);const [copied,setCopied]=useState('');const hero=useRef<HTMLElement>(null);const still=reduced||paused;
 useEffect(()=>{const q=matchMedia('(prefers-reduced-motion: reduce)');const update=()=>setReduced(q.matches);q.addEventListener('change',update);const move=(e:PointerEvent)=>{journey.x=e.clientX/innerWidth*2-1;journey.y=1-e.clientY/innerHeight*2;};window.addEventListener('pointermove',move,{passive:true});const visibility=()=>setVisible(!document.hidden);document.addEventListener('visibilitychange',visibility);return()=>{q.removeEventListener('change',update);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pointermove',move);};},[]);
 return <><a className="skip" href="#work">Skip to selected work</a><header><a href="#origin" className="brand" aria-label="Yogesh C home">YC<span> / </span></a><nav aria-label="Main navigation"><a href="#work">Work</a><a href="#profile">Profile</a><a href="#contact">Contact</a><a href="/original/assets/Yogesh_C_Resume_AIML.pdf" download>Resume</a></nav></header><div className={'scene '+(failed?'unavailable':'')} aria-hidden="true">{!failed&&<SceneBoundary onFail={()=>setFailed(true)}><Canvas frameloop={still||!visible?'demand':'always'} dpr={[1,1.5]} camera={{position:[0,0,9],fov:42}} gl={{antialias:true,alpha:true}} onCreated={({gl})=>{gl.domElement.addEventListener('webglcontextlost',()=>setFailed(true),{once:true});}}><Suspense fallback={null}><Sculpture still={still}/></Suspense></Canvas></SceneBoundary>}</div><main><section id="origin" className="hero" ref={hero}><div className="hero-copy"><p className="eyebrow"><strong className="identity">YOGESH C</strong><span className="designation">AI ENGINEER</span></p><h1>Intelligence,<br/><em>engineered.</em></h1><p className="intro">I turn raw data into useful systems.<br/>Retrieval, prediction and reliable delivery.</p><div className="actions"><a className="primary" href="#work">Explore selected work</a><a className="text-link" href="/original/assets/Yogesh_C_Resume_AIML.pdf" download>Download resume</a></div></div><div className="hero-bottom"><div className="metrics"><div><strong>1.09%</strong><span>CortexHR holdout WAPE</span></div><div><strong>9,995</strong><span>RAG documents / tables</span></div><div><strong>51,291</strong><span>Sales records / week</span></div></div></div></section><Work/><section id="profile" className="section profile"><div className="section-head"><div><p className="eyebrow">PROFILE</p><h2>Built through <em>practice.</em></h2></div><a className="text-link" href="/original/assets/Yogesh_C_Resume_AIML.pdf" download>Full resume</a></div><div className="profile-grid"><div className="experience"><h3>Experience</h3><article><span>2026 · 1 month · Remote</span><h4>AI/ML Intern · Fobes Skill Itech</h4><p>CortexHR: a 20-task capstone with six HR capabilities, explainability and deployed monitoring.</p></article><article><span>May–Jul 2026</span><h4>Data Analyst Intern · Aarviya Labs</h4><p>Dynamic pricing, recommendation engines, PostgreSQL ETL and Dockerized reporting.</p></article><article><span>Jan–Jul 2025</span><h4>Innovation Engineer Trainee · Forge</h4><p>Testing and integration across three teams and two major automation workflows.</p></article></div><div className="skills"><h3>Technical toolkit</h3><dl><dt>Intelligence</dt><dd>RAG · FAISS · Gemini · Ollama · Prompt engineering</dd><dt>Models</dt><dd>Scikit-learn · TensorFlow · LightGBM · XGBoost · Prophet · SHAP</dd><dt>Systems</dt><dd>Python · SQL · FastAPI · PostgreSQL · SQLAlchemy · Docker</dd><dt>Delivery</dt><dd>Render · Vercel · Git · Gradio · Streamlit · Plotly · Power BI</dd></dl><details><summary>Education & certifications</summary><p><strong>B.Tech · AI & Data Science</strong><br/>Kumaraguru College of Technology · 2022–2026</p><ul><li>IBM AI Engineering with Python</li><li>TensorFlow · Coursera</li><li>GenAI Data Analytics · Tata Forage</li><li>Azure AI Fundamentals</li><li>Data Science with Python · Great Learning</li></ul><small>Titles as listed in the resume; credential links not supplied.</small></details></div></div></section><section id="contact" className="section contact-section"><div><p className="eyebrow">LET’S CONNECT</p><h2>Something worth <em>building?</em></h2><a className="email" href="mailto:yogeshyogs014@gmail.com">yogeshyogs014@gmail.com</a></div><div className="contact-links"><a href="https://github.com/Yogesh-004" target="_blank" rel="noreferrer">GitHub</a><a href="https://linkedin.com/in/yogeshc118/" target="_blank" rel="noreferrer">LinkedIn</a><a href="/original/assets/Yogesh_C_Resume_AIML.pdf" download>Resume PDF</a><button onClick={async()=>{try{await navigator.clipboard.writeText('yogeshyogs014@gmail.com');setCopied('Email copied');}catch{setCopied('Select the email address to copy it.');}}}>Copy email</button><span role="status">{copied}</span></div><footer><span>Yogesh C · AI Engineer</span><a href="#origin">Back to top</a></footer></section></main></>;
}
createRoot(document.getElementById('root')!).render(<App/>);

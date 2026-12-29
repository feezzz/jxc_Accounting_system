import {useEffect, useRef} from 'react'
import {Pause, Play} from 'lucide-react'
import orbit from './assets/orbit.png'

type Meteor={x:number,y:number,vx:number,vy:number,len:number,life:number,max:number,color:string}

function stars(canvas:HTMLCanvasElement, scenery:HTMLDivElement|null, target:{x:number,y:number}){
  const context=canvas.getContext('2d')
  if(!context)return
  const ctx=context
  let w=0,h=0,frame=0,last=0,elapsed=0,running=false
  let curX=0,curY=0,nextMeteor=2.6
  const meteors:Meteor[]=[]

  const resize=new ResizeObserver(()=>{
    const scale=Math.min(devicePixelRatio,2)
    w=canvas.clientWidth
    h=canvas.clientHeight
    canvas.width=Math.round(w*scale)
    canvas.height=Math.round(h*scale)
    ctx.setTransform(scale,0,0,scale,0,0)
  })
  resize.observe(canvas)

  const palette=['#e8fdff','#67d4ff','#bcaeff','#ffffff','#73f5d4']
  const dust=Array.from({length:230},(_,i)=>({
    x:Math.random(),y:Math.random(),
    depth:Math.random()**1.85,
    phase:i*1.433,
    twinkle:1.6+(i%7)*.38,
    flare:i%17===0,
    color:palette[i%palette.length]
  }))

  const nebulae=[
    {x:.72,y:.28,r:.38,vx:-.003,vy:.001,color:'rgba(56,148,255,0.065)'},
    {x:.42,y:.62,r:.32,vx:.0025,vy:-.0012,color:'rgba(148,104,255,0.05)'},
    {x:.86,y:.58,r:.28,vx:-.002,vy:.0015,color:'rgba(68,236,204,0.045)'}
  ]

  function spawnMeteor(){
    const startX=.32+Math.random()*.72
    const startY=Math.random()*.42
    const speed=420+Math.random()*360
    meteors.push({
      x:startX*w,y:startY*h,
      vx:-speed*.92,vy:speed*.35,
      len:70+Math.random()*95,
      life:0,max:.55+Math.random()*.45,
      color:Math.random()>.35?'#9ef6ff':'#d4bcff'
    })
  }

  function draw(time:number){
    if(!running)return
    frame=requestAnimationFrame(draw)
    const dt=last?Math.min((time-last)/1000,.04):.016
    last=time;elapsed+=dt

    // Smooth spring-damped parallax for the starship layer
    if(scenery){
      const ease=1-Math.exp(-dt*5.5)
      curX+=(target.x-curX)*ease
      curY+=(target.y-curY)*ease
      scenery.style.transform=`translate3d(${curX.toFixed(2)}px,${curY.toFixed(2)}px,0)`
    }

    const dash=Number(canvas.dataset.burst||0)
    const warpRaw=dash?Math.max(0,1-(time-dash)/1450):0
    const speed=warpRaw**2.4

    ctx.clearRect(0,0,w,h)

    // Subtle drifting nebula wisps
    for(const n of nebulae){
      const nx=((n.x+Math.sin(elapsed*.16+n.r*10)*.04)+1)%1
      const ny=((n.y+Math.cos(elapsed*.13+n.r*7)*.03)+1)%1
      const rad=Math.max(w,h)*n.r
      const g=ctx.createRadialGradient(nx*w,ny*h,0,nx*w,ny*h,rad)
      g.addColorStop(0,n.color)
      g.addColorStop(1,'rgba(6,9,20,0)')
      ctx.globalAlpha=1+speed*.9
      ctx.fillStyle=g
      ctx.fillRect(nx*w-rad,ny*h-rad,rad*2,rad*2)
    }

    // Layered starfield with twinkling diffraction flares & warp streaks
    for(const p of dust){
      const z=p.depth
      const adv=(.009+.062*z+speed*(.78+z*1.15))*dt
      p.x=(p.x-adv+1)%1
      p.y=(p.y+adv*.38)%1
      const x=p.x*w,y=p.y*h
      const size=.5+z*1.65
      const twinkle=.44+.32*Math.cos(elapsed*p.twinkle+p.phase)+.22*z
      const fadeLeft=x<w*.28?.38+.62*(x/(w*.28)):1
      const alpha=Math.min(1,twinkle*fadeLeft)
      ctx.globalAlpha=alpha

      if(speed>.02||z>.94){
        const len=(speed*135+14)*(.35+z)
        const tx=x+len, ty=y-len*.31
        const trail=ctx.createLinearGradient(x,y,tx,ty)
        trail.addColorStop(0,p.color)
        trail.addColorStop(.35,p.color+'aa')
        trail.addColorStop(1,p.color+'00')
        ctx.lineWidth=size*(.55+speed*.45)
        ctx.lineCap='round'
        ctx.strokeStyle=trail
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(tx,ty);ctx.stroke()
      }else{
        ctx.fillStyle=p.color
        ctx.beginPath()
        ctx.arc(x,y,size*.65,0,Math.PI*2)
        ctx.fill()
        if(p.flare&&z>.45&&alpha>.45){
          const arm=size*3.2*(.7+.3*Math.sin(elapsed*2.4+p.phase))
          ctx.globalAlpha=alpha*.42
          ctx.strokeStyle=p.color
          ctx.lineWidth=.7
          ctx.beginPath()
          ctx.moveTo(x-arm,y);ctx.lineTo(x+arm,y)
          ctx.moveTo(x,y-arm);ctx.lineTo(x,y+arm)
          ctx.stroke()
        }
      }
    }

    // Occasional diagonal shooting meteors
    nextMeteor-=dt
    if(nextMeteor<=0&&w>400){
      spawnMeteor()
      nextMeteor=3.8+Math.random()*4.4
    }
    for(let i=meteors.length-1;i>=0;i--){
      const m=meteors[i]
      m.life+=dt
      if(m.life>=m.max){meteors.splice(i,1);continue}
      m.x+=m.vx*dt;m.y+=m.vy*dt
      const progress=m.life/m.max
      const fade=Math.sin(progress*Math.PI)
      const mag=Math.hypot(m.vx,m.vy)||1
      const tailX=m.x-m.vx/mag*m.len
      const tailY=m.y-m.vy/mag*m.len
      const grad=ctx.createLinearGradient(m.x,m.y,tailX,tailY)
      grad.addColorStop(0,'#ffffff')
      grad.addColorStop(.2,m.color)
      grad.addColorStop(1,m.color+'00')
      ctx.globalAlpha=fade*.85
      ctx.strokeStyle=grad
      ctx.lineWidth=1.5
      ctx.lineCap='round'
      ctx.beginPath();ctx.moveTo(m.x,m.y);ctx.lineTo(tailX,tailY);ctx.stroke()
      ctx.fillStyle='#ffffff'
      ctx.beginPath();ctx.arc(m.x,m.y,1.6,0,Math.PI*2);ctx.fill()
    }
    ctx.globalAlpha=1
  }

  const visible=new IntersectionObserver(entries=>{
    running=entries[0].isIntersecting
    cancelAnimationFrame(frame)
    last=0
    if(running)frame=requestAnimationFrame(draw)
  })
  visible.observe(canvas)
  return ()=>{
    running=false;cancelAnimationFrame(frame);resize.disconnect();visible.disconnect()
    if(scenery)scenery.style.transform=''
  }
}

export function Flight({motion,boost,toggle}:{motion:boolean,boost:number,toggle:()=>void}){
  const scenery=useRef<HTMLDivElement>(null)
  const canvas=useRef<HTMLCanvasElement>(null)
  const target=useRef({x:0,y:0})
  const generation=useRef(boost)

  useEffect(()=>{
    if(!motion){
      if(scenery.current)scenery.current.style.transform=''
      return
    }
    const stop=stars(canvas.current!,scenery.current,target.current)
    const move=(event:PointerEvent)=>{
      if(event.pointerType!=='mouse')return
      target.current.x=(event.clientX/innerWidth-.5)*20
      target.current.y=(event.clientY/innerHeight-.4)*14
    }
    window.addEventListener('pointermove',move,{passive:true})
    return ()=>{stop?.();window.removeEventListener('pointermove',move)}
  },[motion])

  useEffect(()=>{
    if(generation.current===boost)return
    generation.current=boost
    if(motion&&canvas.current)canvas.current.dataset.burst=String(performance.now())
  },[boost,motion])

  return <>
    <div className="flight" aria-hidden="true">
      <div className="scenery" ref={scenery}><div className="cruiser">
        <img src={orbit} alt="" draggable={false}/>
        {motion&&<svg viewBox="0 0 2172 724" fill="none">
          <defs>
            <radialGradient id="beam"><stop stopColor="white"/><stop offset=".17" stopColor="#bcfaff" stopOpacity=".96"/><stop offset=".4" stopColor="#21ceff" stopOpacity=".7"/><stop offset="1" stopColor="#1257ff" stopOpacity="0"/></radialGradient>
            <linearGradient id="ion"><stop stopColor="#776aff" stopOpacity="0"/><stop offset=".52" stopColor="#399eff"/><stop offset="1" stopColor="#fff"/></linearGradient>
            <linearGradient id="ion2"><stop stopColor="#42ebc0" stopOpacity="0"/><stop offset=".48" stopColor="#70eaff"/><stop offset="1" stopColor="#fff"/></linearGradient>
          </defs>
          <g className={'nozzle'+(boost>0?' boosted':'')} key={'n'+boost}>
            <circle cx="1131" cy="360" r="76" fill="url(#beam)"/>
            <circle cx="1250" cy="399" r="88" fill="url(#beam)"/>
            <ellipse cx="1248" cy="400" rx="268" ry="4.5" fill="url(#beam)" transform="rotate(-13 1248 400)"/>
            {boost>0&&<circle className="warp-ring" cx="1192" cy="381" r="64" stroke="#8ff8ff" strokeWidth="5" fill="none"/>}
          </g>
          <g stroke="url(#ion)" strokeWidth="4" strokeLinecap="round" className="ion">
            <path d="M1130 359 Q919 400 773 497 T235 730" pathLength="900"/>
            <path d="M1250 400 Q991 492 794 605 T420 755" pathLength="900" stroke="url(#ion2)"/>
          </g>
        </svg>}
      </div></div>
      <canvas ref={canvas}/>
    </div>
    <button className="motion" title={motion?'暂停动效':'启用动效'} aria-label={motion?'暂停动效':'启用动效'} onClick={toggle}>{motion?<Pause fill="currentColor" size={13}/>:<Play fill="currentColor" size={13}/>}</button>
  </>
}

export function InnerSky({motion}:{motion:boolean}){
  const canvas=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    if(!motion||!canvas.current)return
    const el=canvas.current
    const ctx=el.getContext('2d')
    if(!ctx)return
    let w=0,h=0,frame=0,last=0,elapsed=0,running=false
    const ro=new ResizeObserver(()=>{
      const s=Math.min(devicePixelRatio,2)
      w=el.clientWidth;h=el.clientHeight
      el.width=Math.round(w*s);el.height=Math.round(h*s)
      ctx.setTransform(s,0,0,s,0,0)
    })
    ro.observe(el)
    const pts=Array.from({length:56},(_,i)=>({
      x:Math.random(),y:Math.random(),z:Math.random()**1.5,p:i*1.7,
      c:['#dffbff','#6ad8ff','#b9a6ff'][i%3]
    }))
    const draw=(t:number)=>{
      if(!running)return
      frame=requestAnimationFrame(draw)
      const dt=last?Math.min((t-last)/1000,.05):.016
      last=t;elapsed+=dt
      ctx.clearRect(0,0,w,h)
      for(const p of pts){
        p.x=(p.x-(.004+.014*p.z)*dt+1)%1
        const x=p.x*w, y=p.y*h
        const fade=Math.max(0,1-p.y*1.05)
        ctx.globalAlpha=(.25+.35*Math.cos(elapsed*1.6+p.p))*fade
        ctx.fillStyle=p.c
        ctx.beginPath();ctx.arc(x,y,.5+p.z*1.1,0,Math.PI*2);ctx.fill()
      }
      ctx.globalAlpha=1
    }
    const io=new IntersectionObserver(e=>{
      running=e[0].isIntersecting
      cancelAnimationFrame(frame);last=0
      if(running)frame=requestAnimationFrame(draw)
    })
    io.observe(el)
    return ()=>{running=false;cancelAnimationFrame(frame);ro.disconnect();io.disconnect()}
  },[motion])
  return <div className="inner-sky-wrap" aria-hidden="true">
    <img className="inner-sky" src={orbit} alt="" draggable={false}/>
    {motion&&<canvas className="inner-stars" ref={canvas}/>}
  </div>
}

import {useEffect, useRef} from 'react'
import {Pause, Play} from 'lucide-react'
import orbit from './assets/orbit.png'

function stars(canvas:HTMLCanvasElement){
  const context=canvas.getContext('2d')
  if(!context)return
  const ctx=context
  let w=0,h=0,frame=0,last=0,elapsed=0,running=false
  const resize=new ResizeObserver(()=>{
    const scale=Math.min(devicePixelRatio,2)
    w=canvas.clientWidth
    h=canvas.clientHeight
    canvas.width=Math.round(w*scale)
    canvas.height=Math.round(h*scale)
    ctx.setTransform(scale,0,0,scale,0,0)
  })
  resize.observe(canvas)
  const dust=Array.from({length:205},(_,i)=>({
    x:Math.random(),y:Math.random(),depth:Math.random()**2,phase:i*1.433,
    color:['#e6fcff','#65ceff','#bcaeff','#ffffff'][i%4]
  }))
  function draw(time:number){
    if(!running)return
    frame=requestAnimationFrame(draw)
    if(time-last<1000/45)return
    const dt=Math.min((time-last)/1000,.05)
    last=time;elapsed+=dt
    const dash=Number(canvas.dataset.burst||0)
    const speed=dash?Math.max(0,1-(time-dash)/1000)**3:0
    ctx.clearRect(0,0,w,h)
    for(const p of dust){
      const z=p.depth
      const adv=(.012+.066*z+speed*(.55+z))*dt
      p.x=(p.x-adv+1)%1
      p.y=(p.y+adv*.4)%1
      const x=p.x*w,y=p.y*h
      const size=.45+z*1.4
      ctx.globalAlpha=(.39+.28*Math.cos(elapsed*2.2+p.phase)+.21*z)*(x<w*.3?.55:1)
      if(speed>.025||z>.96){
        const len=(speed*88+12)*z
        const trail=ctx.createLinearGradient(x,y,x+len,y-len*.28)
        trail.addColorStop(0,p.color)
        trail.addColorStop(1,p.color+'00')
        ctx.lineWidth=size*.65
        ctx.strokeStyle=trail
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+len,y-len*.28);ctx.stroke()
      }else{
        ctx.fillStyle=p.color
        ctx.fillRect(x,y,size,size)
      }
    }
  }
  const visible=new IntersectionObserver(entries=>{
    running=entries[0].isIntersecting
    cancelAnimationFrame(frame)
    if(running)frame=requestAnimationFrame(draw)
  })
  visible.observe(canvas)
  return ()=>{running=false;cancelAnimationFrame(frame);resize.disconnect();visible.disconnect()}
}

export function Flight({motion,boost,toggle}:{motion:boolean,boost:number,toggle:()=>void}){
  const scene=useRef<HTMLDivElement>(null)
  const canvas=useRef<HTMLCanvasElement>(null)
  const generation=useRef(boost)
  useEffect(()=>{
    const host=scene.current!
    if(!motion)return
    const stop=stars(canvas.current!)
    const move=(event:PointerEvent)=>{
      if(event.pointerType!=='mouse')return
      const x=(event.clientX/innerWidth-.5)*17
      const y=(event.clientY/innerHeight-.4)*13
      host.style.setProperty('--x',x+'px')
      host.style.setProperty('--y',y+'px')
    }
    window.addEventListener('pointermove',move)
    return ()=>{stop?.();host.removeAttribute('style');window.removeEventListener('pointermove',move)}
  },[motion])
  useEffect(()=>{
    if(generation.current===boost)return
    generation.current=boost
    if(motion)canvas.current!.dataset.burst=String(performance.now())
  },[boost,motion])

  return <>
    <div className="flight" aria-hidden="true" ref={scene}>
      <div className="scenery"><div className="cruiser">
        <img src={orbit} alt="" draggable={false}/>
        {motion&&<svg viewBox="0 0 2172 724" fill="none">
          <defs>
            <radialGradient id="beam"><stop stopColor="white"/><stop offset=".17" stopColor="#bcfaff" stopOpacity=".96"/><stop offset=".4" stopColor="#21ceff" stopOpacity=".7"/><stop offset="1" stopColor="#1257ff" stopOpacity="0"/></radialGradient>
            <linearGradient id="ion"><stop stopColor="#776aff" stopOpacity="0"/><stop offset=".52" stopColor="#399eff"/><stop offset="1" stopColor="#fff"/></linearGradient>
          </defs>
          <g className="nozzle" key={boost}>
            <circle cx="1131" cy="360" r="73" fill="url(#beam)"/>
            <circle cx="1250" cy="399" r="83" fill="url(#beam)"/>
            <ellipse cx="1248" cy="400" rx="253" ry="4" fill="url(#beam)" transform="rotate(-13 1248 400)"/>
          </g>
          <g stroke="url(#ion)" strokeWidth="4" strokeLinecap="round" className="ion">
            <path d="M1130 359 Q919 400 773 497 T235 730" pathLength="900"/>
            <path d="M1250 400 Q991 492 794 605 T420 755" pathLength="900"/>
          </g>
        </svg>}
      </div></div>
      <canvas ref={canvas}/>
    </div>
    <button className="motion" title={motion?'暂停动效':'启用动效'} aria-label={motion?'暂停动效':'启用动效'} onClick={toggle}>{motion?<Pause fill="currentColor" size={13}/>:<Play fill="currentColor" size={13}/>}</button>
  </>
}


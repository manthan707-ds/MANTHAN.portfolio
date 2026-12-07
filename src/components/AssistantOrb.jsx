import { useEffect, useState } from 'react';
import './assistantOrb.css';

// The black animated orb that opens the assistant (bottom-right corner).
// - When the cursor is on the orb (or it is tabbed to), the robot's two glowing eyes pop up inside the orb, the eyes follow the
//   cursor, and a bubble above the orb says who it is.
// - attractIn="hero" / "contact": the same pop-up also happens by itself, to catch the eye, while that page is on screen.
//   About 1.5 s after the page appears, for about 5 s, then again every ~11 s, at most 3 times per visit.
//   Once a visitor points at the orb, it stops doing it by itself.
// It is only the look: the parent passes onClick / aria-label exactly as it did for the old text button.

const POPS = {};       // how many times each page has popped up this visit
const MAX_POPS = 3;

export default function AssistantOrb({ className = '', attractIn, ...props }) {
  const [auto, setAuto] = useState(false);
  const [hover, setHover] = useState(false);
  const shown = auto || hover;

  useEffect(() => {
    if (!attractIn) return undefined;
    const el = document.getElementById(attractIn);
    if (!el || !('IntersectionObserver' in window)) return undefined;
    let visible = false, timer = 0;
    const cycle = () => {
      if (!visible || (POPS[attractIn] || 0) >= MAX_POPS) return;
      POPS[attractIn] = (POPS[attractIn] || 0) + 1;
      setAuto(true);
      timer = setTimeout(() => { setAuto(false); timer = setTimeout(cycle, 11000); }, 5500);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.intersectionRatio > 0.4;
      clearTimeout(timer);
      if (visible) timer = setTimeout(cycle, 1500); else setAuto(false);
    }, { threshold: [0, 0.4, 1] });
    io.observe(el);
    return () => { io.disconnect(); clearTimeout(timer); };
  }, [attractIn]);

  // point the eyes toward the cursor, a few pixels at most
  const look = (e) => {
    const el = e.currentTarget, r = el.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 36);
    el.style.setProperty('--px', ((dx / d) * k * 3).toFixed(2) + 'px');
    el.style.setProperty('--py', ((dy / d) * k * 3).toFixed(2) + 'px');
  };
  const enter = (e) => { if (e.pointerType === 'touch') return; setHover(true); if (attractIn) POPS[attractIn] = MAX_POPS; };
  const leave = () => setHover(false);
  const focusIn = (e) => { if (e.currentTarget.matches(':focus-visible')) setHover(true); };

  return (
    <button type="button" className={'aorb ' + className + (shown ? ' aorb-on' : '')}
      onPointerMove={look} onPointerEnter={enter} onPointerLeave={leave} onFocus={focusIn} onBlur={leave} {...props}>
      <span className="aorb-glow" aria-hidden="true" />
      <span className="aorb-body" aria-hidden="true">
        <i className="aorb-swirl" />
        <i className="aorb-swirl aorb-b" />
        <i className="aorb-shine" />
        <span className="aorb-eyes"><b className="aorb-eye" /><b className="aorb-eye" /></span>
      </span>
      <span className="aorb-tip" aria-hidden="true">MANTHAN’s ASSISTANT here</span>
    </button>
  );
}

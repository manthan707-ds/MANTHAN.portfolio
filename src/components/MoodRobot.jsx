import { useEffect, useId, useRef } from 'react';
import './moodRobot.css';

// A small robot face with moods, coloured from the site theme (--accent). The assistant decides the mood.
// mood: idle | happy | thinking | surprised | sad | angry | sleepy
// The eyes follow the cursor while this is on screen.
const clamp = (v) => Math.max(-1, Math.min(1, v));

function Eye({ side, x, id }) {
  return (
    <g transform={`translate(${x} 140)`}>
      <g className={'mr-gaze ' + side}><g className="mr-eye"><g className="mr-blink">
        <g filter={`url(#${id}glow)`}>
          <g clipPath={`url(#${id}ec)`}>
            <ellipse rx="24" ry="32" fill={`url(#${id}cy)`} />
            <rect className="mr-lt" x="-50" y="-120" width="100" height="120" />
            <rect className="mr-lb" x="-50" y="0" width="100" height="120" />
          </g>
        </g>
      </g></g></g>
    </g>
  );
}

export default function MoodRobot({ mood = 'idle', size = 80, label = 'Assistant', className = '', as: Tag = 'button', ...props }) {
  const uid = useId().replace(/:/g, '');
  const rootRef = useRef(null);
  const headRef = useRef(null);
  const moodRef = useRef(mood);
  moodRef.current = mood;

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const svg = root.querySelector('svg');
    const gazers = [...root.querySelectorAll('.mr-gaze')];
    const blinkers = [...root.querySelectorAll('.mr-blink')];
    const head = headRef.current;
    const target = { x: 0, y: 0 }, cur = { x: 0, y: 0 };
    let raf = 0, blinkTimer = 0, offTimer = 0;

    const onMove = (e) => {
      const r = svg.getBoundingClientRect();
      target.x = clamp((e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2));
      target.y = clamp((e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2));
    };
    window.addEventListener('pointermove', onMove);

    const tick = (t) => {
      let tx = target.x, ty = target.y;
      const m = moodRef.current;
      if (m === 'thinking') { tx = Math.sin(t / 350) * 0.9; ty = -0.7; } // scanning
      else if (m === 'sleepy') { tx = 0; ty = 0.6; }                     // looking down
      cur.x += (tx - cur.x) * 0.12;
      cur.y += (ty - cur.y) * 0.12;
      gazers.forEach((g) => { g.style.transform = `translate(${cur.x * 8}px,${cur.y * 6}px)`; });
      head.style.transform = `translate(${cur.x * 4}px,${cur.y * 3}px) rotate(${cur.x * 3}deg)`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const blink = () => {
      blinkTimer = setTimeout(() => {
        if (moodRef.current !== 'sleepy') {
          blinkers.forEach((b) => b.classList.add('on'));
          offTimer = setTimeout(() => blinkers.forEach((b) => b.classList.remove('on')), 120);
        }
        blink();
      }, 2500 + Math.random() * 2500);
    };
    blink();

    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(raf); clearTimeout(blinkTimer); clearTimeout(offTimer);
    };
  }, []);

  return (
    <Tag ref={rootRef} className={'mrobot ' + className} data-mood={mood} style={{ width: size }} {...(Tag === 'button' ? { type: 'button', 'aria-label': label } : { 'aria-hidden': true })} {...props}>
      <svg viewBox="0 0 320 300" aria-hidden="true">
        <defs>
          <radialGradient id={`${uid}sh`} cx=".35" cy=".25" r=".9">
            <stop offset="0" style={{ stopColor: 'var(--mr-shell-a)' }} /><stop offset="1" style={{ stopColor: 'var(--mr-shell-b)' }} />
          </radialGradient>
          <linearGradient id={`${uid}cy`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--mr-eye-a)' }} /><stop offset="1" style={{ stopColor: 'var(--mr-eye-b)' }} />
          </linearGradient>
          <filter id={`${uid}glow`} x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="4" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <clipPath id={`${uid}ec`}><ellipse rx="24" ry="32" /></clipPath>
        </defs>
        <ellipse className="mr-shadow" cx="160" cy="288" rx="72" ry="8" />
        <g className="mr-float"><g className="mr-head" ref={headRef}>
          {/* headphones */}
          <rect x="20" y="118" width="36" height="86" rx="18" className="mr-phone" />
          <rect x="29" y="130" width="7" height="62" rx="3.5" className="mr-stripe" />
          <rect x="264" y="118" width="36" height="86" rx="18" className="mr-phone" />
          <rect x="284" y="130" width="7" height="62" rx="3.5" className="mr-stripe" />
          {/* shell + visor */}
          <rect x="148" y="33" width="24" height="9" rx="4.5" className="mr-nub" />
          <rect x="48" y="40" width="224" height="220" rx="100" fill={`url(#${uid}sh)`} />
          <rect x="66" y="62" width="188" height="170" rx="82" className="mr-visor" />
          <Eye side="l" x={118} id={uid} />
          <Eye side="r" x={202} id={uid} />
          {/* cheeks, mouth, smile */}
          <ellipse className="mr-blush" cx="100" cy="190" rx="13" ry="6" />
          <ellipse className="mr-blush" cx="220" cy="190" rx="13" ry="6" />
          <ellipse className="mr-mouth" cx="160" cy="196" rx="7" ry="10" fill={`url(#${uid}cy)`} />
          <path className="mr-smile" d="M146 190 Q160 206 174 190" strokeWidth="5" strokeLinecap="round" fill="none" />
          {/* glass highlight */}
          <path d="M86 96 Q100 74 140 70" stroke="#fff" strokeOpacity=".14" strokeWidth="10" strokeLinecap="round" fill="none" />
          {/* sleeping Z's */}
          <text className="mr-z" x="248" y="64">z</text>
          <text className="mr-z" x="248" y="64">z</text>
          <text className="mr-z" x="248" y="64">Z</text>
        </g></g>
      </svg>
    </Tag>
  );
}

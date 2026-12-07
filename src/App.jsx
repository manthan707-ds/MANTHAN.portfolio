import { lazy, memo, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { sound } from './lib/audio';
import SoundToggle from './components/SoundToggle';
import Preloader from './components/Preloader';
import Cursor from './components/Cursor';
import Navbar from './components/Navbar';
import Hero from './sections/Hero/Hero';
import About from './sections/About/About';
import TechStack from './sections/TechStack/TechStack';
import Work from './sections/Work/Work';
import ContactAssistant from './sections/Contact/ContactAssistant';
import AssistantFab from './components/AssistantFab';
import OnePage from './components/OnePage';

// three.js lives in its own file that loads while the preloader plays, so the main bundle parses faster
const HeroScene = lazy(() => import('./components/HeroScene'));

// All five pages in one memoised block. App changes state when the Work section scrolls in/out and when a project
// panel opens; without this, every one of those changes re-rendered the whole site (Tech Stack included) in one go.
const Pages = memo(function Pages({ loaded, onModalChange }) {
  return (
    <main>
      <Hero loaded={loaded} />          {/* #hero       */}
      <About />                          {/* #about      */}
      <TechStack />                      {/* #tech-stack */}
      <Work contactHref="#contact" onModalChange={onModalChange} />    {/* #work       */}
      <div id="contact">                 {/* #contact: last page */}
        <ContactAssistant />
      </div>
    </main>
  );
});

export default function App() {
  const [loaded, setLoaded] = useState(false); // flips to true when the preloader hands off
  const [workOpen, setWorkOpen] = useState(false); // a Work project panel is open

  // transition sound: the moment loading hits 100% and the hero animation pops in
  useEffect(() => { if (loaded) sound.play('transition'); }, [loaded]);

  // projects.mp3 while the Work section is on screen or a project panel is open; main.mp3 everywhere else.
  // Tracked in a ref (not state) so scrolling in/out of Work does not re-render the page.
  const zone = useRef({ visible: false, open: false });
  const syncZone = () => sound.setZone(zone.current.visible || zone.current.open ? 'projects' : 'main');
  useEffect(() => {
    const el = document.getElementById('work');
    if (!el || !('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver(([e]) => { zone.current.visible = e.intersectionRatio > 0.3; syncZone(); }, { threshold: [0, 0.3, 0.6, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const onModalChange = useCallback((open) => {
    zone.current.open = open; syncZone(); setWorkOpen(open);
    document.documentElement.classList.toggle('work-open', open); // hides the nav so it cannot cover the panel's close button
  }, []);

  // Once the hero has scrolled away, the fixed background layers (3D canvas, glow, vignette) are hidden behind
  // solid pages anyway. Hiding them stops the browser from compositing them on every scroll frame.
  useEffect(() => {
    const el = document.getElementById('hero');
    if (!el || !('IntersectionObserver' in window)) return undefined;
    const root = document.documentElement;
    const io = new IntersectionObserver(([e]) => root.classList.toggle('hero-gone', !e.isIntersecting));
    io.observe(el);
    return () => { io.disconnect(); root.classList.remove('hero-gone'); };
  }, []);

  return (
    <div className={loaded ? 'app loaded' : 'app'}>
      <a className="skip" href="#hero">Skip to content</a>

      {/* fixed background layers: only visible behind the hero (later sections have solid backgrounds) */}
      <div className="glow" aria-hidden="true" />
      <Suspense fallback={null}><HeroScene started={loaded} /></Suspense>
      <div className="vignette" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />

      <Cursor />
      <Preloader onExit={() => setLoaded(true)} />
      <Navbar />
      <SoundToggle show={loaded} />
      <OnePage hidden={!loaded || workOpen} />   {/* makes the whole site feel like one continuous page */}
      <AssistantFab show={loaded && !workOpen} />   {/* assistant button on every page */}

      <Pages loaded={loaded} onModalChange={onModalChange} />
    </div>
  );
}

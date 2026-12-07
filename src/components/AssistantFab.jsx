import { useEffect, useState } from 'react';
import ContactAssistant from '../sections/Contact/ContactAssistant';
import AssistantOrb from './AssistantOrb';
import './assistantFab.css';

// Floating black orb that opens the assistant, visible on every page. It pops its eyes and bubble up by itself on the hero page.
// Click: the assistant opens full-screen on top of whatever page you are on. Esc or the cross closes it.
// It hides itself while the Contact page is on screen (the assistant is already there) and while a Work project is open.
export default function AssistantFab({ show = true }) {
  const [open, setOpen] = useState(false);
  const [onContact, setOnContact] = useState(false);

  useEffect(() => {
    const el = document.getElementById('contact');
    if (!el || !('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver(([e]) => setOnContact(e.intersectionRatio > 0.5), { threshold: [0, 0.5, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    document.body.classList.toggle('locked', open);
    document.documentElement.classList.toggle('assistant-open', open); // hides the nav so it cannot cover the assistant's close button
    return () => { document.body.classList.remove('locked'); document.documentElement.classList.remove('assistant-open'); };
  }, [open]);

  return (
    <>
      {show && !open && !onContact && (
        <AssistantOrb className="aorb-fixed" attractIn="hero" onClick={() => setOpen(true)} aria-label="Open the AI assistant" aria-haspopup="dialog" />
      )}
      {open && (
        <div className="afab-layer" role="dialog" aria-modal="true" aria-label="AI assistant">
          <ContactAssistant fullscreen startView="assistant" onClose={() => setOpen(false)} />
        </div>
      )}
    </>
  );
}

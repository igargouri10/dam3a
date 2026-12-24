"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { Undo2, X } from "lucide-react";
import { countAt, magneticPull, slideStart } from "@/lib/motion";
import { prefersReducedMotion } from "./reduced";

/** Browsers show :active for the mouse and the space bar, not for Enter. This covers both keys the same way. */
export function PressFeedback() {
  useEffect(() => {
    let pressed: HTMLElement | null = null;
    const release = () => { pressed?.removeAttribute("data-pressed"); pressed = null; };
    const press = (event: KeyboardEvent) => {
      if (event.repeat || (event.key !== "Enter" && event.key !== " ")) return;
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>("button,a") : null;
      if (!target || (event.key === " " && target.tagName === "A")) return;
      release();
      pressed = target;
      target.setAttribute("data-pressed", "");
    };
    document.addEventListener("keydown", press);
    document.addEventListener("keyup", release);
    window.addEventListener("blur", release);
    return () => { document.removeEventListener("keydown", press); document.removeEventListener("keyup", release); window.removeEventListener("blur", release); };
  }, []);
  return null;
}

/** One marker shared by all tabs of its parent. It slides and resizes to the child with the `active` class. */
export function TabIndicator({ active }: { active: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const marker = ref.current!, parent = marker.parentElement!;
    const place = () => {
      const tab = parent.querySelector<HTMLElement>(":scope > .active");
      if (!tab || !tab.offsetWidth) { marker.removeAttribute("data-on"); return; }
      const appearing = !marker.hasAttribute("data-on");
      if (appearing) marker.style.transition = "none";
      marker.style.width = `${tab.offsetWidth}px`;
      marker.style.height = `${tab.offsetHeight}px`;
      marker.style.transform = `translate(${tab.offsetLeft}px, ${tab.offsetTop}px)`;
      if (appearing) { marker.getBoundingClientRect(); marker.style.transition = ""; marker.setAttribute("data-on", ""); }
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(parent);
    for (const tab of parent.children) if (tab !== marker) observer.observe(tab);
    return () => observer.disconnect();
  }, [active]);
  return <span className="tab-indicator" ref={ref} aria-hidden="true" />;
}

/**
 * A whole number that counts to its value with a CSS transition (see `--n` in motion.css), so it starts at first
 * paint and turns round by itself. The real figure stays in the page for screen readers and to hold the width.
 */
export function Num({ value }: { value: number }) {
  if (!Number.isInteger(value)) return <>{value}</>;
  return <data className="num" value={value}><bdi className="num-final">{value}</bdi><bdi className="num-live num-css" aria-hidden="true" style={{ "--to": value } as CSSProperties} /></data>;
}

/** Same idea for figures that need a formatter, such as money. Counts only when the value changes. */
export function CountTo({ value, format }: { value: number; format: (value: number) => string }) {
  const [shown, setShown] = useState(value), current = useRef(value);
  useEffect(() => {
    const from = current.current, start = performance.now();
    if (from === value) return;
    const show = (next: number) => { current.current = next; setShown(next); };
    let frame = requestAnimationFrame(function step(time) {
      const progress = prefersReducedMotion() ? 1 : (time - start) / 350;
      show(countAt(from, value, progress));
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <data className="num" value={value}><bdi className="num-final">{format(value)}</bdi><bdi className="num-live" aria-hidden="true">{format(shown)}</bdi></data>;
}

/** Content that enters from the side the visitor is heading to: later tabs from the right, earlier ones from the left. */
export function SlidePanel({ index, className, children }: { index: number; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), previous = useRef(index);
  useLayoutEffect(() => {
    const element = ref.current!, from = previous.current;
    previous.current = index;
    if (from === index || prefersReducedMotion()) return;
    const distance = 32, x = slideStart(from, index, new DOMMatrix(getComputedStyle(element).transform).m41, distance);
    for (const animation of element.getAnimations()) if (animation.id === "slide") animation.cancel();
    element.animate([{ transform: `translateX(${x}px)`, opacity: 1 - Math.abs(x) / distance }, { transform: "none", opacity: 1 }], { id: "slide", duration: 280, easing: "cubic-bezier(.2,.8,.2,1)" });
  }, [index]);
  return <div className="slide-clip"><div className={className} ref={ref}>{children}</div></div>;
}

/** Leans its child a few pixels towards a mouse. The wrapper itself stays put so the target does not run away. */
export function Magnetic({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const lean = (x: number, y: number) => { ref.current?.style.setProperty("--lean-x", `${x}px`); ref.current?.style.setProperty("--lean-y", `${y}px`); };
  const follow = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    const box = ref.current!.getBoundingClientRect();
    lean(magneticPull(event.clientX - box.left - box.width / 2, 6), magneticPull(event.clientY - box.top - box.height / 2, 4));
  };
  return <div className="magnetic" ref={ref} onPointerMove={follow} onPointerLeave={() => lean(0, 0)}>{children}</div>;
}

/** Tells each card where the mouse is, so one soft light runs across the whole group. */
export function Spotlight({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const follow = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    const group = ref.current!;
    const boxes = [...group.children].map((card) => card.getBoundingClientRect());
    [...group.children].forEach((card, index) => {
      (card as HTMLElement).style.setProperty("--light-x", `${event.clientX - boxes[index].left}px`);
      (card as HTMLElement).style.setProperty("--light-y", `${event.clientY - boxes[index].top}px`);
    });
    group.setAttribute("data-lit", "");
  };
  return <div className={`${className} spotlight`} ref={ref} onPointerMove={follow} onPointerLeave={() => ref.current?.removeAttribute("data-lit")}>{children}</div>;
}

/** A native <details> that grows into its content and back. Without JavaScript it simply opens. */
export function ExpandingCard({ className, summary, children }: { className: string; summary: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null), running = useRef<Animation | null>(null);
  const toggle = (event: React.MouseEvent) => {
    event.preventDefault();
    const card = ref.current!, from = card.getBoundingClientRect().height;
    const expand = running.current ? card.dataset.expanded !== "true" : !card.open;
    running.current?.cancel();
    running.current = null;
    card.dataset.expanded = String(expand);
    card.open = expand;
    const to = card.getBoundingClientRect().height;
    if (prefersReducedMotion() || from === to) return;
    card.open = true; // the content stays visible while the card closes over it
    const animation = card.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 280, easing: "cubic-bezier(.2,.8,.2,1)" });
    running.current = animation;
    animation.onfinish = () => { card.open = expand; running.current = null; };
  };
  return <details className={className} ref={ref}><summary onClick={toggle}>{summary}</summary>{children}</details>;
}

/** Plus and tick drawn with the same two strokes. */
export function PlusCheck({ checked }: { checked: boolean }) {
  return <svg className="plus-check" data-checked={checked} viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /><path d="M5 12h14" /></svg>;
}

/** A compact button that widens into its own confirmation. */
export function ExpandingConfirm({ label, confirmLabel, cancelLabel, onConfirm }: { label: string; confirmLabel: string; cancelLabel: string; onConfirm: () => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null), compact = useRef<HTMLButtonElement>(null), choices = useRef<HTMLDivElement>(null), cancel = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const face = open ? choices.current! : compact.current!;
    const fit = () => { root.current!.style.width = `${face.offsetWidth}px`; };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(face);
    return () => observer.disconnect();
  }, [open]);
  const change = (next: boolean) => { setOpen(next); requestAnimationFrame(() => (next ? cancel : compact).current?.focus({ preventScroll: true })); };
  return <div className="expanding-confirm" ref={root} data-open={open} onKeyDown={(event) => { if (event.key === "Escape" && open) change(false); }}>
    <button type="button" className="secondary-action" ref={compact} inert={open} aria-expanded={open} onClick={() => change(true)}>{label}</button>
    <div className="expanding-choices" ref={choices} inert={!open}>
      <button type="button" className="secondary-action danger" onClick={() => { change(false); onConfirm(); }}>{confirmLabel}</button>
      <button type="button" className="secondary-action" ref={cancel} onClick={() => change(false)}>{cancelLabel}</button>
    </div>
  </div>;
}

export function UndoToast({ message, onUndo, onDismiss, focusUndo = false }: { message: string; onUndo: () => void; onDismiss: () => void; focusUndo?: boolean }) {
  const undo = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (focusUndo) undo.current?.focus({ preventScroll: true }); }, [focusUndo, message]);
  return <div className="undo-toast"><span>{message}</span><button type="button" ref={undo} onClick={onUndo}><Undo2 size={15} />Undo</button><button type="button" className="undo-dismiss" aria-label="Dismiss" onClick={onDismiss}><X size={15} /></button></div>;
}

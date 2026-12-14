import { useEffect, useRef, useState, type RefObject } from "react";

// Calls `fn` on scroll/resize, at most once per animation frame.
function useOnScroll(fn: () => void) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => {
    let frame = 0;
    const run = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => fnRef.current());
    };
    run();
    window.addEventListener("scroll", run, { passive: true });
    window.addEventListener("resize", run);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", run);
      window.removeEventListener("resize", run);
    };
  }, []);
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

// How far the whole page has been scrolled, 0..1 (the header progress bar).
export function usePageProgress() {
  const [p, setP] = useState(0);
  useOnScroll(() => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    setP(max > 0 ? clamp01(window.scrollY / max) : 0);
  });
  return p;
}

// How far a section has been scrolled through, 0..1: 0 while its top is
// still below 80% of the viewport, 1 once its bottom passes 55%.
export function useSectionProgress(ref: RefObject<HTMLElement | null>) {
  const [p, setP] = useState(0);
  useOnScroll(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    const start = vh * 0.8;
    const end = vh * 0.55 - r.height;
    setP(clamp01((start - r.top) / (start - end)));
  });
  return p;
}

// True once the element has scrolled into view (stays true).
export function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || inView) return;
    if (typeof IntersectionObserver === "undefined") return setInView(true);
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [inView]);
  return { ref, inView };
}

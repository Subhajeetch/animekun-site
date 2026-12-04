import { useCallback, useEffect, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import {
  dismissAdBlockerGotIt,
  dismissAdBlockerPermanently,
  shouldShowAdBlockerNotice,
} from "@/utils/watchStorage";

const DISPLAY_DURATION_MS = 10_000;
const SLIDE_ANIMATION_MS = 500;

type NoticePhase = "entering" | "visible" | "exiting";

export default function AdBlockerNotice() {
  const [shouldMount, setShouldMount] = useState(() => shouldShowAdBlockerNotice());
  const [phase, setPhase] = useState<NoticePhase>("entering");
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmountTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    if (unmountTimerRef.current) {
      clearTimeout(unmountTimerRef.current);
      unmountTimerRef.current = null;
    }
  }, []);

  const startExit = useCallback(() => {
    clearTimers();
    setPhase("exiting");
    unmountTimerRef.current = setTimeout(() => {
      setShouldMount(false);
    }, SLIDE_ANIMATION_MS);
  }, [clearTimers]);

  useEffect(() => {
    if (!shouldMount) return;

    const rafId = requestAnimationFrame(() => {
      setPhase("visible");
    });

    dismissTimerRef.current = setTimeout(startExit, DISPLAY_DURATION_MS);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimers();
    };
  }, [clearTimers, shouldMount, startExit]);

  const handleGotIt = () => {
    dismissAdBlockerGotIt();
    startExit();
  };

  const handleDontShowAgain = () => {
    dismissAdBlockerPermanently();
    startExit();
  };

  if (!shouldMount) return null;

  const isVisible = phase === "visible";

  return (
    <aside
      role="status"
      aria-live="polite"
      aria-label="Ad blocker tip"
      data-state={phase}
      className={[
        "fixed bottom-4 right-4 z-[90] w-[calc(100vw-2rem)] max-w-sm",
        "border border-zinc-800 border-l-2 border-l-primary bg-background/95 backdrop-blur-md shadow-2xl overflow-hidden",
        "transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]",
        isVisible
          ? "translate-x-0 opacity-100"
          : "translate-x-[calc(100%+2rem)] opacity-0 pointer-events-none",
      ].join(" ")}
    >
      <div className="px-4 pt-3.5 pb-3.5">
        <div className="flex items-center gap-2 mb-1.5">
          <ShieldCheck size={16} className="text-primary shrink-0" aria-hidden="true" />
          <p className="text-sm font-bold tracking-tight text-foreground">
            Use ad blockers
          </p>
        </div>

        <p className="text-xs leading-relaxed text-zinc-400">
          We don&apos;t put ads, but the server does — so we recommend using an ad blocker or
          browsers that block ads.
        </p>

        <div className="mt-3.5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleDontShowAgain}
            className="text-xs font-medium text-zinc-400 hover:text-zinc-200 hover:underline underline-offset-4 transition-colors cursor-pointer"
          >
            Don&apos;t show again
          </button>

          <button
            type="button"
            onClick={handleGotIt}
            className="px-3.5 py-1.5 bg-primary/15 border border-primary/70 text-primary hover:bg-primary hover:text-zinc-950 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>

      <div aria-hidden="true" className="h-0.5 w-full bg-zinc-800/80 overflow-hidden">
        <div
          className={[
            "h-full w-full bg-primary/70 origin-left transition-transform ease-linear",
            isVisible ? "scale-x-0" : "scale-x-100",
          ].join(" ")}
          style={{ transitionDuration: isVisible ? "10000ms" : "0ms" }}
        />
      </div>
    </aside>
  );
}

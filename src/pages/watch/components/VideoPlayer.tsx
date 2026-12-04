import { useState, useEffect, useRef, useCallback } from "react";
import { LoaderCircle, Settings, X, ChevronRight, ChevronLeft } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { EpisodeData, PlayerEvent, Server } from "@/types/watch";
import CustomImage from "@/components/common/custom-image";

const STRMCX_ORIGIN = "https://strm.cx";
const STRMCX_PROTOCOL = "strmcx/v1";

type LoadingState = "idle" | "loading" | "success" | "error";

interface Progress {
  currentTime: number;
  duration: number;
  percent: number;
}

const LS_VIDEO_AUTOPLAY = "player:video-autoplay";
const LS_NEXT_AUTOPLAY = "player:autoplay-next";

function readVideoAutoplay(): boolean {
  try {
    return localStorage.getItem(LS_VIDEO_AUTOPLAY) !== "false";
  } catch {
    return true;
  }
}
function writeVideoAutoplay(v: boolean): void {
  try {
    localStorage.setItem(LS_VIDEO_AUTOPLAY, v ? "true" : "false");
  } catch {
    // ignore storage errors
  }
}
function readAutoplayNext(): boolean {
  try {
    return localStorage.getItem(LS_NEXT_AUTOPLAY) !== "false";
  } catch {
    return true;
  }
}
function writeAutoplayNext(v: boolean): void {
  try {
    localStorage.setItem(LS_NEXT_AUTOPLAY, v ? "true" : "false");
  } catch {
    // ignore storage errors
  }
}
function formatTime(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function getEpisodeNum(ep: EpisodeData | null | undefined): number | null {
  if (!ep) return null;
  const num = Number(ep.episode ?? ep.episodeNumber);
  return Number.isFinite(num) ? num : null;
}

interface VideoPlayerProps {
  src: string | null;
  currentServer: Server | null;
  title?: string;
  animeCover?: string;
  currentEpisode?: number | null;
  episodeTitle?: string;
  handleEpisodeSelect?: (ep: EpisodeData, num: number) => void;
  prevEp?: EpisodeData | null;
  nextEp?: EpisodeData | null;
  loadingState: LoadingState;
  onProgress?: (progress: Progress) => void;
}

function buildPlayerIframeSrc(rawSrc: string, autoPlay: boolean): string {
  if (rawSrc.startsWith("https://animeembed.com/")) {
    return rawSrc;
  }
  if (rawSrc.startsWith("https://www.vidy.st/")) {
    return `${rawSrc}&autoplay=${autoPlay ? "true" : "false"}`;
  }
  if (rawSrc.startsWith("https://strm.cx/")) {
    if (!autoPlay) return rawSrc;
    return `${rawSrc}${rawSrc.includes("?") ? "&" : "?"}autoplay=1`;
  }
  return `${rawSrc}${rawSrc.includes("?") ? "&" : "?"}autoplay=${
    autoPlay ? "true" : "false"
  }&_=${Date.now()}`;
}

function normalizeStrmcxEvent(eventName: string, payload: unknown): PlayerEvent | null {
  if (eventName === "strmcx-ended") {
    return { type: "complete" };
  }
  if (
    (eventName === "strmcx-time-update" || eventName === "strmcx-state-change") &&
    payload &&
    typeof payload === "object"
  ) {
    const p = payload as Record<string, unknown>;
    const currentTime =
      typeof p.currentTime === "number"
        ? p.currentTime
        : typeof p.time === "number"
          ? p.time
          : null;
    if (currentTime === null) return null;

    const duration = typeof p.duration === "number" ? p.duration : 0;
    const rawPercent = typeof p.percent === "number" ? p.percent : 0;
    return {
      type: "progress",
      currentTime,
      duration,
      percent: rawPercent,
    };
  }
  return null;
}

export default function VideoPlayer({
  src,
  currentServer,
  title,
  animeCover,
  episodeTitle,
  currentEpisode,
  handleEpisodeSelect,
  prevEp,
  nextEp,
  loadingState,
  onProgress,
}: VideoPlayerProps) {
  const [videoAutoplay, setVideoAutoplay] = useState(true);
  const [autoplayNext, setAutoplayNext] = useState(true);
  const [iframeSrc, setIframeSrc] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [iframeNonce, setIframeNonce] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const strmPortRef = useRef<MessagePort | null>(null);

  const isStrmcx = Boolean(iframeSrc?.startsWith(`${STRMCX_ORIGIN}/`));

  useEffect(() => {
    setVideoAutoplay(readVideoAutoplay());
    setAutoplayNext(readAutoplayNext());
  }, []);

  useEffect(() => {
    setProgress(null);
    strmPortRef.current?.close();
    strmPortRef.current = null;

    if (!src) {
      setIframeSrc(null);
      return;
    }

    setIframeSrc(null);

    const id = requestAnimationFrame(() => {
      const va = readVideoAutoplay();
      setIframeNonce((n) => n + 1);
      setIframeSrc(buildPlayerIframeSrc(src, va));
    });

    return () => cancelAnimationFrame(id);
  }, [src]);

  const stateRef = useRef({
    autoplayNext,
    nextEp,
    handleEpisodeSelect,
    currentServer,
    src,
    onProgress,
  });
  useEffect(() => {
    stateRef.current = {
      autoplayNext,
      nextEp,
      handleEpisodeSelect,
      currentServer,
      src,
      onProgress,
    };
  });

  const applyPlayerEvent = useCallback((playerEvent: PlayerEvent) => {
    const {
      autoplayNext: shouldAdvance,
      nextEp: next,
      handleEpisodeSelect: onSelect,
      onProgress: reportProgress,
    } = stateRef.current;

    if (playerEvent.type === "complete") {
      const nextEpNum = getEpisodeNum(next);
      if (shouldAdvance && next && nextEpNum != null) {
        onSelect?.(next, nextEpNum);
      }
      return;
    }

    if (playerEvent.type === "progress") {
      const { currentTime, duration } = playerEvent;
      const percent =
        playerEvent.percent != null && playerEvent.percent > 0
          ? playerEvent.percent
          : duration > 0
            ? (currentTime / duration) * 100
            : 0;
      const nextProgress = { currentTime, duration, percent };
      setProgress(nextProgress);
      reportProgress?.(nextProgress);
    }
  }, []);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      const { currentServer: activeServer, src: activeSrc } = stateRef.current;
      if (!activeServer?.normalizer) return;

      if (activeSrc) {
        try {
          const expectedOrigin = new URL(activeSrc).origin;
          if (event.origin && event.origin !== expectedOrigin) return;
        } catch {
          // ignore malformed URL check
        }
      }

      let data = event.data;
      if (typeof data === "string") {
        try {
          data = JSON.parse(data);
        } catch {
          return;
        }
      }

      const playerEvent = activeServer.normalizer(data);
      if (!playerEvent) return;
      applyPlayerEvent(playerEvent);
    }

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [applyPlayerEvent]);

  const sendStrmcxCommand = useCallback((command: string, payload?: unknown) => {
    strmPortRef.current?.postMessage({
      protocol: STRMCX_PROTOCOL,
      type: "command",
      command,
      payload,
    });
  }, []);

  const toggleIframeFullscreen = useCallback(() => {
    const frame = iframeRef.current;
    if (!frame) return;
    try {
      const request =
        document.fullscreenElement === frame
          ? document.exitFullscreen?.()
          : frame.requestFullscreen?.();
      request?.catch(() => {
        // ignore fullscreen permission rejections
      });
    } catch {
      // ignore unsupported fullscreen errors
    }
  }, []);

  const handleIframeLoad = useCallback(() => {
    strmPortRef.current?.close();
    strmPortRef.current = null;

    if (!iframeSrc?.startsWith(`${STRMCX_ORIGIN}/`)) return;
    const frame = iframeRef.current;
    if (!frame?.contentWindow || typeof MessageChannel === "undefined") return;

    const channel = new MessageChannel();
    strmPortRef.current = channel.port1;
    channel.port1.onmessage = ({ data }: MessageEvent) => {
      if (!data || typeof data !== "object") return;
      const msg = data as {
        protocol?: string;
        type?: string;
        event?: string;
        payload?: { id?: number } & Record<string, unknown>;
      };
      if (msg.protocol !== STRMCX_PROTOCOL || msg.type !== "event" || !msg.event) {
        return;
      }

      if (msg.event === "strmcx-fullscreen-request") {
        toggleIframeFullscreen();
      }
      if (msg.event === "strmcx-keydown" && typeof msg.payload?.id === "number") {
        sendStrmcxCommand("resolve-keydown", {
          id: msg.payload.id,
          consumed: false,
        });
      }

      const normalized = normalizeStrmcxEvent(msg.event, msg.payload);
      if (normalized) {
        applyPlayerEvent(normalized);
      }
    };

    try {
      frame.contentWindow.postMessage(
        { protocol: STRMCX_PROTOCOL, type: "connect" },
        STRMCX_ORIGIN,
        [channel.port2]
      );
    } catch {
      channel.port1.close();
      strmPortRef.current = null;
    }
  }, [applyPlayerEvent, iframeSrc, sendStrmcxCommand, toggleIframeFullscreen]);

  useEffect(() => {
    if (!isStrmcx) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== "f" ||
        event.repeat ||
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      ) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target?.closest?.("input, textarea, select, [contenteditable]")) return;
      event.preventDefault();
      toggleIframeFullscreen();
    };

    const onFullscreenChange = () => {
      sendStrmcxCommand("set-external-fullscreen", {
        active: document.fullscreenElement === iframeRef.current,
      });
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      strmPortRef.current?.close();
      strmPortRef.current = null;
    };
  }, [isStrmcx, sendStrmcxCommand, toggleIframeFullscreen]);

  const handleVideoAutoplayToggle = () => {
    const next = !videoAutoplay;
    setVideoAutoplay(next);
    writeVideoAutoplay(next);
  };

  const handleAutoplayNextToggle = () => {
    const next = !autoplayNext;
    setAutoplayNext(next);
    writeAutoplayNext(next);
  };

  const prevEpNum = getEpisodeNum(prevEp);
  const nextEpNum = getEpisodeNum(nextEp);

  return (
    <>
      <div className="w-full flex flex-col gap-0">
        <div
          className="relative w-full bg-black border bg-linear-to-b from-transparent via-primary/50 to-transparent"
          style={{ aspectRatio: "16/9" }}
          aria-label={`Video player${title ? ` — ${title}` : ""}`}
        >
          {loadingState === "loading" ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-zinc-950">
              <LoaderCircle size={24} className="animate-spin" />
              <p className="text-xs uppercase tracking-widest text-foreground font-medium">
                Getting episodes &amp; servers...
              </p>
            </div>
          ) : iframeSrc ? (
            <iframe
              key={iframeNonce}
              ref={iframeRef}
              onLoad={handleIframeLoad}
              src={iframeSrc}
              className="absolute inset-0 w-full h-full bg-black"
              frameBorder="0"
              allow="autoplay; fullscreen; picture-in-picture"
              allowFullScreen
              title={episodeTitle ?? title ?? "Anime Episode"}
              aria-label={`Playing: ${episodeTitle ?? "Episode"}`}
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-zinc-950">
              <div className="w-16 h-16 border border-zinc-700 flex items-center justify-center">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.5}
                  className="w-8 h-8 text-zinc-600"
                >
                  <path
                    strokeLinecap="square"
                    d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.347a1.125 1.125 0 0 1 0 1.972l-11.54 6.347a1.125 1.125 0 0 1-1.667-.986V5.653Z"
                  />
                </svg>
              </div>
              <p className="text-xs uppercase tracking-widest text-zinc-600 font-medium">
                Select an episode &amp; server to play
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 px-3 py-2 bg-primary/2 border border-t-0">
          <button
            type="button"
            onClick={() =>
              prevEp && prevEpNum != null && handleEpisodeSelect?.(prevEp, prevEpNum)
            }
            disabled={prevEpNum == null}
            aria-label="Previous episode"
            className="flex items-center gap-2 px-4 py-2 border text-xs uppercase tracking-widest font-bold text-foreground/60 hover:border-primary hover:text-primary transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <ChevronLeft size={14} />
            Prev
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Player settings"
            className="flex items-center gap-1.5 px-4 py-2 text-xs uppercase tracking-widest font-bold border text-foreground/60 hover:border-primary hover:text-primary transition-colors"
          >
            <Settings size={14} />
            Settings
          </button>

          <button
            type="button"
            onClick={() =>
              nextEp && nextEpNum != null && handleEpisodeSelect?.(nextEp, nextEpNum)
            }
            disabled={nextEpNum == null}
            aria-label="Next episode"
            className="flex items-center gap-2 px-4 py-2 border text-xs uppercase tracking-widest font-bold text-foreground/60 hover:border-primary hover:text-primary transition-colors disabled:opacity-30 disabled:cursor-not-allowed ml-auto"
          >
            Next
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="p-0 gap-0 max-w-xl w-full border bg-background shadow-2xl overflow-hidden rounded-none [&>button]:hidden">
          <div className="relative overflow-hidden">
            <DialogClose className="absolute top-2 right-2 z-10 text-muted-foreground/50 rounded-none hover:text-primary hover:border-primary transition-colors shrink-0 bg-transparent h-7 w-7 flex items-center justify-center border">
              <X size={16} />
            </DialogClose>
            <DialogTitle className="sr-only">Player Settings</DialogTitle>

            {animeCover ? (
              <div
                className="absolute inset-0 scale-110"
                style={{
                  backgroundImage: `url(${animeCover})`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                  filter: "blur(24px) brightness(0.25) saturate(1.4)",
                }}
              />
            ) : (
              <div className="absolute inset-0 bg-zinc-800" />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-transparent to-zinc-900/70" />

            <div className="relative flex gap-3.5 p-4">
              {animeCover ? (
                <CustomImage
                  width={72}
                  height={96}
                  src={animeCover}
                  alt={title ?? "Anime cover"}
                  className="w-18 h-24 object-cover shrink-0 border-white/10 shadow-lg border-2"
                />
              ) : (
                <div className="w-18 h-24 bg-muted shrink-0 flex items-center justify-center border">
                  <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 text-foreground/80">
                    <path d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.347a1.125 1.125 0 0 1 0 1.972l-11.54 6.347a1.125 1.125 0 0 1-1.667-.986V5.653Z" />
                  </svg>
                </div>
              )}

              <div className="flex flex-col justify-between min-w-0 flex-1 py-0.5">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.15em] text-primary font-bold mb-1">
                    Now Watching
                  </p>
                  <p className="text-[16px] font-bold text-foreground leading-snug line-clamp-2">
                    {title ?? "Unknown Anime"}
                  </p>
                  <p className="text-[12px] text-foreground/50 mt-0.5 truncate">
                    {currentEpisode != null && (
                      <span className="text-zinc-500">Ep {currentEpisode}</span>
                    )}
                    {episodeTitle && currentEpisode != null && (
                      <span className="text-zinc-600"> · </span>
                    )}
                    {episodeTitle}
                  </p>
                </div>

                {progress && (
                  <div className="mt-3">
                    <div className="w-full h-0.75 bg-muted overflow-hidden">
                      <div
                        className="h-full bg-primary transition-all duration-700 ease-out"
                        style={{
                          width: `${Math.min(Math.max(progress.percent, 0), 100)}%`,
                        }}
                      />
                    </div>
                    <div className="flex justify-between mt-1.5">
                      <span className="text-[10px] tabular-nums text-foreground/80">
                        {formatTime(progress.currentTime)}
                      </span>
                      <span className="text-[10px] tabular-nums text-foreground/80">
                        {progress.duration > 0 ? formatTime(progress.duration) : "--:--"}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="px-4 pt-3 pb-4 border-t space-y-0.5">
            <p className="text-[9px] uppercase tracking-[0.15em] text-primary font-bold mb-2">
              Player Settings
            </p>

            <SettingRow
              label="Autoplay next episode"
              description="Advance to the next episode automatically when this one ends"
              hint="Might not work for some servers (can't retrieve data)"
              active={autoplayNext}
              onToggle={handleAutoplayNextToggle}
            />

            <SettingRow
              label="Video autoplay"
              description="Start playing video automatically when you load or switch episodes"
              hint="Might not work for some servers"
              active={videoAutoplay}
              onToggle={handleVideoAutoplayToggle}
            />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function SettingRow({
  label,
  description,
  hint,
  active,
  onToggle,
}: {
  label: string;
  description?: string;
  hint?: string;
  active: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 border-b last:border-0">
      <div className="flex flex-col min-w-0">
        <span className="text-[14px] font-bold text-foreground/80 uppercase tracking-wide leading-tight">
          {label}
        </span>
        {description && (
          <span className="text-[11px] text-foreground/20 mt-0.5 leading-snug">
            {description}
          </span>
        )}
        {hint && (
          <span className="text-[10px] text-foreground/15 mt-0.5 italic leading-snug">
            - {hint}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={onToggle}
        role="switch"
        aria-checked={active}
        aria-label={label}
        className={`relative cursor-pointer shrink-0 w-9 h-5 rounded-full transition-colors duration-200 focus-visible:outline focus-visible:outline-primary ${
          active ? "bg-primary" : "bg-muted"
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-4 h-4 bg-foreground/80 shadow-sm transition-transform duration-200 ${
            active ? "translate-x-4" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

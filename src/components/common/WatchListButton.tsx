import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
} from "react";
import { createPortal } from "react-dom";
import {
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  Eye,
  FolderHeart,
  PauseCircle,
  Plus,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import type {
  CustomWatchList,
  StoredAnimeSnapshot,
  WatchListEntry,
  WatchListStatus,
} from "@/types/watch";
import {
  createCustomList,
  DEFAULT_WATCH_LISTS,
  getCustomLists,
  getStatusLabel,
  getWatchListEntry,
  removeFromWatchList,
  setAnimeWatchStatus,
  subscribeStorage,
  toggleAnimeInCustomList,
} from "@/utils/watchStorage";

interface WatchListButtonProps {
  anime: StoredAnimeSnapshot;
  variant?: "detail" | "watch";
  className?: string;
}

const STATUS_ICONS: Record<
  WatchListStatus,
  {
    icon: ComponentType<{ className?: string }>;
    accentClass: string;
  }
> = {
  watching: { icon: Eye, accentClass: "text-emerald-400" },
  plan_to_watch: { icon: Bookmark, accentClass: "text-sky-400" },
  completed: { icon: CheckCircle2, accentClass: "text-primary" },
  on_hold: { icon: PauseCircle, accentClass: "text-amber-400" },
  dropped: { icon: XCircle, accentClass: "text-rose-400" },
};

export default function WatchListButton({
  anime,
  variant = "detail",
  className = "",
}: WatchListButtonProps) {
  const [open, setOpen] = useState(false);
  const [entry, setEntry] = useState<WatchListEntry | null>(() =>
    getWatchListEntry(anime.id)
  );
  const [customLists, setCustomLists] = useState<CustomWatchList[]>(() =>
    getCustomLists()
  );

  const [creating, setCreating] = useState(false);
  const [newListName, setNewListName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [menuPos, setMenuPos] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
  }>({ top: 0, left: 0, width: 288 });

  useEffect(() => {
    const sync = () => {
      setEntry(getWatchListEntry(anime.id));
      setCustomLists(getCustomLists());
    };
    sync();
    return subscribeStorage(sync);
  }, [anime.id]);

  const updateMenuPosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const menuWidth = Math.min(288, viewportW - 16);

    let left = rect.left;
    if (left + menuWidth > viewportW - 8) {
      left = viewportW - menuWidth - 8;
    }
    if (left < 8) left = 8;

    const spaceBelow = viewportH - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < 300 && spaceAbove > spaceBelow;

    if (openUpward) {
      setMenuPos({
        bottom: viewportH - rect.top + 6,
        left,
        width: menuWidth,
      });
    } else {
      setMenuPos({
        top: rect.bottom + 6,
        left,
        width: menuWidth,
      });
    }
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updateMenuPosition();
  }, [open, creating, customLists.length, updateMenuPosition]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
      setCreating(false);
      setCreateError(null);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (creating) {
          setCreating(false);
          setCreateError(null);
          return;
        }
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", updateMenuPosition, true);
    window.addEventListener("resize", updateMenuPosition);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", updateMenuPosition, true);
      window.removeEventListener("resize", updateMenuPosition);
    };
  }, [open, creating, updateMenuPosition]);

  useEffect(() => {
    if (creating) {
      const id = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(id);
    }
  }, [creating]);

  const handleSelectStatus = (status: WatchListStatus) => {
    const nextStatus = entry?.status === status ? null : status;
    const updated = setAnimeWatchStatus(anime, nextStatus);
    setEntry(updated);
  };

  const handleToggleCustomList = (listId: string) => {
    const updated = toggleAnimeInCustomList(anime, listId);
    setEntry(updated);
  };

  const handleCreateCustomList = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createCustomList(newListName);
    if (!res.ok) {
      if (res.reason === "empty") setCreateError("Enter a list name.");
      else if (res.reason === "duplicate") setCreateError("That list already exists.");
      else setCreateError("Maximum custom list limit reached.");
      return;
    }

    const updated = toggleAnimeInCustomList(anime, res.list.id);
    setCustomLists(getCustomLists());
    setEntry(updated);
    setNewListName("");
    setCreateError(null);
    setCreating(false);
  };

  const handleRemoveAll = () => {
    removeFromWatchList(anime.id);
    setEntry(null);
    setOpen(false);
  };

  const inAnyList = entry !== null;
  const activeStatus = entry?.status ?? null;
  const customCount = entry?.customListIds.length ?? 0;

  let buttonLabel = "Add to List";
  let ActiveIcon: ComponentType<{ className?: string }> = Plus;
  let iconClass = "";

  if (activeStatus) {
    buttonLabel =
      customCount > 0
        ? `${getStatusLabel(activeStatus)} (+${customCount})`
        : getStatusLabel(activeStatus);
    ActiveIcon = STATUS_ICONS[activeStatus].icon;
    iconClass = STATUS_ICONS[activeStatus].accentClass;
  } else if (customCount > 0) {
    const firstList = customLists.find((l) => l.id === entry?.customListIds[0]);
    buttonLabel =
      customCount === 1 && firstList ? firstList.name : `${customCount} Lists`;
    ActiveIcon = FolderHeart;
    iconClass = "text-primary";
  }

  const triggerClasses =
    variant === "watch"
      ? `inline-flex items-center gap-2 px-3 py-2 border text-xs font-bold uppercase tracking-wider transition-colors shrink-0 ${
          inAnyList
            ? "border-primary bg-primary/10 text-primary hover:bg-primary/20"
            : "border-border hover:border-primary text-foreground/80 hover:text-primary"
        } ${className}`
      : `inline-flex items-center gap-2 px-3 md:px-5 py-2.5 border text-sm font-bold uppercase tracking-wider transition-colors ${
          inAnyList
            ? "border-primary bg-primary/10 text-primary hover:bg-primary/20"
            : "border-border hover:border-primary text-foreground hover:text-primary"
        } ${className}`;

  const menuPortal =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            role="dialog"
            aria-label="Manage watch lists"
            style={{
              position: "fixed",
              top: menuPos.top,
              bottom: menuPos.bottom,
              left: menuPos.left,
              width: menuPos.width,
              zIndex: 80,
            }}
            className="border border-zinc-700 bg-background/95 backdrop-blur-md text-foreground shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-zinc-800 bg-zinc-900/60">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">
                Save to List
              </span>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setCreating(false);
                  setCreateError(null);
                }}
                aria-label="Close list menu"
                className="text-zinc-500 hover:text-foreground transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto py-1">
              {/* Default Status Lists */}
              <div className="px-3 py-1.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">
                  Watch Status
                </p>
              </div>
              <div role="group" aria-label="Watch status options">
                {DEFAULT_WATCH_LISTS.map((option) => {
                  const isSelected = activeStatus === option.id;
                  const meta = STATUS_ICONS[option.id];
                  const Icon = meta.icon;

                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isSelected}
                      onClick={() => handleSelectStatus(option.id)}
                      className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-bold uppercase tracking-wider transition-colors ${
                        isSelected
                          ? "bg-primary/10 text-primary border-l-2 border-primary"
                          : "text-zinc-300 hover:bg-zinc-800/70 hover:text-white"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSelected ? "text-primary" : meta.accentClass
                          }`}
                        />
                        <span className="truncate">{option.label}</span>
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-primary" />}
                    </button>
                  );
                })}
              </div>

              {/* Custom Lists */}
              <div className="mt-1 pt-1.5 border-t border-zinc-800">
                <div className="px-3 py-1.5 flex items-center justify-between">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">
                    Your Lists
                  </p>
                  {customLists.length > 0 && (
                    <span className="text-[10px] text-zinc-600 tabular-nums">
                      {customLists.length}
                    </span>
                  )}
                </div>

                {customLists.length === 0 ? (
                  <p className="px-3.5 py-1.5 text-[11px] text-zinc-600">
                    No custom lists yet.
                  </p>
                ) : (
                  <div role="group" aria-label="Custom watch lists">
                    {customLists.map((list) => {
                      const checked = entry?.customListIds.includes(list.id) ?? false;
                      return (
                        <button
                          key={list.id}
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={checked}
                          onClick={() => handleToggleCustomList(list.id)}
                          className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-bold tracking-wide transition-colors ${
                            checked
                              ? "bg-primary/10 text-primary border-l-2 border-primary"
                              : "text-zinc-300 hover:bg-zinc-800/70 hover:text-white"
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <FolderHeart
                              className={`w-3.5 h-3.5 shrink-0 ${
                                checked ? "text-primary" : "text-zinc-500"
                              }`}
                            />
                            <span className="truncate">{list.name}</span>
                          </span>
                          <span
                            className={`w-4 h-4 border flex items-center justify-center shrink-0 ${
                              checked
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-zinc-700 bg-zinc-900"
                            }`}
                          >
                            {checked && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Inline Create Custom List */}
            <div className="border-t border-zinc-800 bg-zinc-900/40">
              {!creating ? (
                <button
                  type="button"
                  onClick={() => {
                    setCreating(true);
                    setCreateError(null);
                  }}
                  className="w-full flex items-center gap-2 px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider text-primary hover:bg-primary/10 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create New List</span>
                </button>
              ) : (
                <form onSubmit={handleCreateCustomList} className="p-3 space-y-2">
                  <div className="flex gap-1.5">
                    <input
                      ref={inputRef}
                      type="text"
                      value={newListName}
                      onChange={(e) => {
                        setNewListName(e.target.value);
                        if (createError) setCreateError(null);
                      }}
                      maxLength={36}
                      placeholder="List name..."
                      aria-label="New list name"
                      className="flex-1 min-w-0 h-8 px-2.5 bg-zinc-950 border border-zinc-700 focus:border-primary text-xs text-foreground placeholder:text-zinc-600 outline-none"
                    />
                    <button
                      type="submit"
                      className="px-3 h-8 bg-primary/85 hover:bg-primary text-primary-foreground text-[11px] font-bold uppercase tracking-wider transition-colors shrink-0"
                    >
                      Create
                    </button>
                  </div>
                  {createError && (
                    <p className="text-[11px] text-destructive">{createError}</p>
                  )}
                </form>
              )}

              {inAnyList && (
                <button
                  type="button"
                  onClick={handleRemoveAll}
                  className="w-full flex items-center gap-2 px-3.5 py-2 border-t border-zinc-800 text-[11px] font-bold uppercase tracking-wider text-zinc-400 hover:text-destructive hover:bg-destructive/10 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove from All Lists</span>
                </button>
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={inAnyList ? `Manage list: ${buttonLabel}` : "Add to List"}
        className={triggerClasses}
      >
        <ActiveIcon className={`w-4 h-4 shrink-0 ${iconClass}`} />
        <span className={variant === "watch" ? "hidden sm:inline truncate max-w-36" : "hidden md:inline truncate max-w-44"}>
          {buttonLabel}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 opacity-70 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {menuPortal}
    </>
  );
}

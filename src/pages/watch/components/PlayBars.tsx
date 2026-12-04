interface MusicBarsProps {
  className?: string;
  barClassName?: string;
}

export default function MusicBars({
  className = "",
  barClassName = "",
}: MusicBarsProps) {
  return (
    <div
      className={`flex items-end gap-1 h-5 text-primary ${className}`}
      aria-label="Playing"
    >
      <div
        className={`h-full w-1 bg-current origin-bottom animate-[music-bar_0.9s_ease-in-out_infinite] ${barClassName}`}
      />
      <div
        className={`h-full w-1 bg-current origin-bottom animate-[music-bar_1.2s_ease-in-out_infinite] ${barClassName}`}
      />
      <div
        className={`h-full w-1 bg-current origin-bottom animate-[music-bar_0.75s_ease-in-out_infinite] ${barClassName}`}
      />
    </div>
  );
}

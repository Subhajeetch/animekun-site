import type { ReactNode } from "react";
import type { HomepageAnime, LatestEpisodeAnime } from "@/types/homepage";
import HomeAnimeCard from "@/pages/home/components/AnimeCard";
import SectionTitle from "@/pages/home/components/SectionTitle";

interface AnimeGridProps {
  id: string;
  title: string;
  icon?: ReactNode;
  items: Array<HomepageAnime | LatestEpisodeAnime>;
  variant?: "wide" | "poster" | "compact";
}

export default function AnimeGrid({
  id,
  title,
  icon,
  items,
  variant = "wide",
}: AnimeGridProps) {
  if (items.length === 0) return null;

  const forThisSeason = id === "this-season";

  return (
    <section className="px-2 mt-6" aria-labelledby={id}>
      <SectionTitle id={id} icon={icon}>
        {title}
      </SectionTitle>
      <div className={forThisSeason ? "grid gap-4 this-season-grid" : "grid gap-4 normal-anime-grid"}>
        {items.map((anime) => (
          <div key={`${id}-${anime.id}`} className="mb-4 last:mb-0">
            <HomeAnimeCard anime={anime} variant={variant} />
          </div>
        ))}
      </div>
    </section>
  );
}

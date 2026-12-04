import { useEffect, useState } from "react";
import { Clock3, Star, TrendingUp } from "lucide-react";
import AnimeRail from "@/pages/home/components/AnimeRail";
import AnimeGrid from "@/pages/home/components/AnimeGrid";
import GenreGrid from "@/pages/home/components/GenreGrid";
import HeroSlider from "@/pages/home/components/HeroSlider";
import TopByTimeTabs from "@/pages/home/components/TopTen";
import HomeLoading from "@/pages/home/components/HomeLoading";
import { getHomepageData } from "@/services/anilist/homepage.service";
import type { HomepageData } from "@/types/homepage";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { isAbortError, notifyApiError } from "@/utils/errors";
import "@/styles/home.css";

function HomeErrorState() {
  return (
    <div className="min-h-screen bg-[#111] px-4 py-24 text-white md:px-10 lg:px-16">
      <section
        className="border border-zinc-800 bg-zinc-950 p-8"
        aria-labelledby="home-error-heading"
      >
        <p className="mb-3 text-xs font-black uppercase text-red-500">Temporary issue</p>
        <h1 id="home-error-heading" className="text-3xl font-black">
          Homepage data is unavailable
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-zinc-400">
          The anime feed could not be loaded right now. Please refresh in a moment.
        </p>
      </section>
    </div>
  );
}

export default function HomePage() {
  useDocumentTitle("AnimeKun - Watch Trending Anime Online");

  const [home, setHome] = useState<HomepageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);

    getHomepageData(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setHome(data);
        setLoading(false);
      })
      .catch((error) => {
        if (isAbortError(error) || controller.signal.aborted) return;
        notifyApiError(error, "home");
        setFailed(true);
        setLoading(false);
      });

    return () => controller.abort();
  }, []);

  if (loading) {
    return <HomeLoading />;
  }

  if (failed || !home) {
    return <HomeErrorState />;
  }

  return (
    <div className="min-h-screen">
      <HeroSlider items={home.spotlight} />
      <GenreGrid />

      <AnimeRail
        id="trending-anime"
        title="Trending Animes"
        icon={<TrendingUp className="h-5 w-5" aria-hidden="true" />}
        variant="poster"
        items={home.trending}
      />

      <div className="flex flex-col lg:flex-row gap-6 w-full">
        <div className="w-full lg:flex-1">
          <AnimeGrid
            id="this-season"
            title="Popular This Season"
            icon={<TrendingUp className="h-5 w-5" aria-hidden="true" />}
            variant="poster"
            items={home.thisSeasonPopular.results.slice(0, 18)}
          />
        </div>
        <div className="w-full lg:w-[435px] lg:shrink-0">
          <TopByTimeTabs items={home.topByTime} />
        </div>
      </div>

      <AnimeGrid
        id="top-rated"
        title={home.topRated.title}
        items={home.topRated.results}
        variant="poster"
      />

      <AnimeGrid
        id="most-popular"
        title={home.mostPopular.title}
        icon={<Star className="h-5 w-5" aria-hidden="true" />}
        items={home.mostPopular.results}
        variant="poster"
      />

      <AnimeGrid
        id="latest-episodes"
        title={home.latestEpisodes.title}
        icon={<Clock3 className="h-5 w-5" aria-hidden="true" />}
        items={home.latestEpisodes.results}
        variant="poster"
      />

      <div className="h-14" />
    </div>
  );
}

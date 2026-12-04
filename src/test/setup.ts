import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { clearToasts } from "@/components/ui/toast";
import { clearHomepageCache } from "@/services/anilist/homepage.service";
import { clearGenreCache } from "@/services/anilist/genre.service";
import { clearCatalogCache } from "@/services/anilist/catalog.service";
import { clearAnimeDetailCache } from "@/services/anilist/anime.service";
import { clearEpisodesCache } from "@/services/episodes/aniZip.service";

function installDomGlobals() {
  if (typeof window !== "undefined") {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });

    if (!window.ResizeObserver) {
      window.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }

    window.scrollTo = vi.fn();
  }
}

beforeEach(() => {
  installDomGlobals();
});

afterEach(() => {
  cleanup();
  clearToasts();
  clearHomepageCache();
  clearGenreCache();
  clearCatalogCache();
  clearAnimeDetailCache();
  clearEpisodesCache();
  vi.restoreAllMocks();
});

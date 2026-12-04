import { useEffect } from "react";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { Header } from "@/components/header/header";
import { TailwindThemeProvider } from "@/components/common/theme-provider";
import ErrorBoundary from "@/components/common/ErrorBoundary";
import { Toaster } from "@/components/ui/toast";
import HomePage from "@/pages/home/HomePage";
import GenresPage from "@/pages/genres/GenresPage";
import GenrePage from "@/pages/genres/GenrePage";
import AnimeDetailPage from "@/pages/anime/AnimeDetailPage";
import WatchPage from "@/pages/watch/WatchPage";
import WatchListPage from "@/pages/WatchListPage";
import HistoryPage from "@/pages/HistoryPage";
import CatalogPage from "@/pages/CatalogPage";
import CategoryPage from "@/pages/CategoryPage";
import NotFoundPage from "@/pages/NotFoundPage";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function WithHeaderLayout() {
  return (
    <>
      <Header />
      <main id="main-content">
        <Outlet />
      </main>
    </>
  );
}

export default function App() {
  return (
    <TailwindThemeProvider>
      <ErrorBoundary>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<Navigate to="/home" replace />} />
          <Route element={<WithHeaderLayout />}>
            <Route path="/home" element={<HomePage />} />
            <Route path="/most-popular" element={<CatalogPage kind="most-popular" />} />
            <Route path="/latest-updated" element={<CatalogPage kind="latest-updated" />} />
            <Route path="/top-100" element={<CatalogPage kind="top-100" />} />
            <Route path="/genres" element={<GenresPage />} />
            <Route path="/genre/:genre" element={<GenrePage />} />
            <Route path="/anime/:animeId" element={<AnimeDetailPage />} />
            <Route path="/watch/:animeId" element={<WatchPage />} />
            <Route path="/watch-list" element={<WatchListPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/category/:catId" element={<CategoryPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        <Toaster />
      </ErrorBoundary>
    </TailwindThemeProvider>
  );
}

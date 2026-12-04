import { Link } from "react-router-dom";
import SearchComponent from "@/components/header/search";
import SideBar from "@/components/header/navbar";

export function Header() {
  return (
    <header className="sticky top-0 z-10 border-b backdrop-blur">
      <div className="flex h-16 w-full items-center gap-4 px-2">
        <SideBar />

        <Link to="/home" className="flex shrink-0 items-center gap-2">
          <img
            src="/images/logo_long.png"
            alt="Logo"
            width={166}
            height={52}
            className="w-32 h-auto md:w-40"
          />
        </Link>

        <div className="flex-1" />

        <div className="ml-2">
          <SearchComponent />
        </div>
      </div>
    </header>
  );
}

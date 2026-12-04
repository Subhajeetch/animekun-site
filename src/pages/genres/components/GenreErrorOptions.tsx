import { Link } from "react-router-dom";

export default function GenreErrorOptions({
  onRetry,
}: {
  onRetry?: () => void;
}) {
  const handleReload = () => {
    if (onRetry) {
      onRetry();
    } else {
      window.location.reload();
    }
  };

  return (
    <p>
      Your Options:{" "}
      <span
        onClick={handleReload}
        className="cursor-pointer text-primary hover:underline"
      >
        Reload
      </span>{" "}
      or{" "}
      <Link to="/home" className="text-primary hover:underline">
        Go to Homepage
      </Link>
    </p>
  );
}

import { Link } from "react-router-dom";

export function NotFound() {
  return (
    <div className="panel p-8 text-center">
      <h1 className="display text-[1.6rem] font-bold">Page not found</h1>
      <Link to="/" className="btn mt-4">
        Back to Today
      </Link>
    </div>
  );
}

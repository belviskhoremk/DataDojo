import { Link, useParams } from "react-router-dom";
import { getContent } from "../content";
import { ExerciseView } from "../components/ExerciseView";
import { Empty } from "../components/ui";

export function ExercisePage() {
  const { id } = useParams();
  const c = getContent();
  const item = c.byId.item.get(id ?? "");
  if (!item) return <Empty>Unknown exercise.</Empty>;
  const siblings = c.items.filter((i) => i.module === item.module);
  const idx = siblings.findIndex((i) => i.id === item.id);
  return (
    <div className="space-y-4">
      <nav className="flex items-center justify-between text-sm" aria-label="Exercise navigation">
        <Link to={`/learn/${item.module}`} className="text-[var(--accent)] underline">
          {item.module} {c.byId.module.get(item.module)?.title}
        </Link>
        <div className="flex gap-2">
          {idx > 0 && (
            <Link className="btn" to={`/exercise/${siblings[idx - 1].id}`}>
              Previous
            </Link>
          )}
          {idx < siblings.length - 1 && (
            <Link className="btn" to={`/exercise/${siblings[idx + 1].id}`}>
              Next
            </Link>
          )}
        </div>
      </nav>
      <ExerciseView key={item.id} item={item} />
    </div>
  );
}

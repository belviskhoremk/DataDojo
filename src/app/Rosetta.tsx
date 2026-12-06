import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getContent } from "../content";
import { Empty, PageHeader } from "../components/ui";

export function RosettaPage() {
  const c = getContent();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const cats = [...new Set(c.rosetta.map((r) => r.category))];
  const rows = useMemo(() => {
    const s = q.toLowerCase();
    return c.rosetta.filter(
      (r) => (cat === "all" || r.category === cat) && (!s || [r.task, r.r, r.python, r.sql ?? "", r.notes ?? ""].some((x) => x.toLowerCase().includes(s))),
    );
  }, [c.rosetta, q, cat]);
  return (
    <div className="space-y-4">
      <PageHeader title="Rosetta" subtitle={`${c.rosetta.length} idioms: the same task in R, Python and SQL.`} />
      <div className="flex flex-wrap gap-2">
        <input className="input max-w-md" placeholder="Search tasks or code, for example: pivot, window, join" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search Rosetta" />
        <select className="input w-auto" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
          <option value="all">All categories</option>
          {cats.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      {!rows.length ? (
        <Empty>No matching rows.</Empty>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[var(--panel-2)]">
              <tr>
                <th scope="col" className="p-2">Task</th>
                <th scope="col" className="p-2 text-[var(--color-lang-r)]">R (tidyverse)</th>
                <th scope="col" className="p-2 text-[var(--color-lang-python)]">Python (pandas)</th>
                <th scope="col" className="p-2 text-[var(--color-lang-sql)]">SQL</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-[var(--border)] align-top">
                  <td className="w-56 p-2">
                    <div className="font-medium">{r.task}</div>
                    <div className="muted text-xs">{r.category}</div>
                    {r.notes && <div className="muted mt-1 text-xs">{r.notes}</div>}
                    {r.exercises.filter((e) => c.byId.item.has(e)).map((e) => (
                      <Link key={e} to={`/exercise/${e}`} className="chip mr-1 mt-1 hover:underline">
                        Practise
                      </Link>
                    ))}
                  </td>
                  <td className="p-2"><pre className="whitespace-pre-wrap font-mono text-xs">{r.r}</pre></td>
                  <td className="p-2"><pre className="whitespace-pre-wrap font-mono text-xs">{r.python}</pre></td>
                  <td className="p-2"><pre className="whitespace-pre-wrap font-mono text-xs">{r.sql ?? ""}</pre></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

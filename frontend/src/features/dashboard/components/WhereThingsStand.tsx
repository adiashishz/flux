import { useState } from "react"
import { Table2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { STATUS_META } from "../status"
import { percent } from "../dashboardLogic"
import { StatusBar } from "./StatusBar"
import type { DashboardGroup } from "@/types"

/** One stacked bar per workspace (and Personal), with a legend and a table view for exact counts. */
export function WhereThingsStand({ groups }: { groups: DashboardGroup[] }) {
  const [asTable, setAsTable] = useState(false)

  return (
    <section
      aria-labelledby="stand-h"
      className="flex min-w-0 flex-[999_1_460px] flex-col gap-4 rounded-[14px] border border-border bg-surface px-5 pt-4.5 pb-5"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="stand-h" className="flex-1 text-[15px] font-semibold tracking-[-0.01em] text-text">
          Where things stand
        </h2>
        <ul aria-label="Legend" className="flex flex-wrap gap-3.5 text-[12.5px] text-text-2">
          {STATUS_META.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={cn("size-2.5 rounded-[3px]", s.fill)} />
              {s.label}
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => setAsTable((v) => !v)}
          aria-pressed={asTable}
          title={asTable ? "Show bars" : "Show as table"}
          aria-label={asTable ? "Show bars" : "Show as table"}
          className={cn(
            "grid size-7 place-items-center rounded-md transition-colors",
            asTable ? "bg-hover text-text" : "text-text-3 hover:bg-hover hover:text-text"
          )}
        >
          <Table2 size={14} />
        </button>
      </div>

      {groups.length === 0 ? (
        <p className="text-sm text-text-3">No cards yet.</p>
      ) : asTable ? (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] tabular-nums">
            <thead>
              <tr className="text-left text-xs text-text-3">
                <th scope="col" className="py-1.5 pr-3 font-medium">Workspace</th>
                {STATUS_META.map((s) => (
                  <th key={s.key} scope="col" className="px-2 py-1.5 text-right font-medium">{s.label}</th>
                ))}
                <th scope="col" className="py-1.5 pl-2 text-right font-medium">% done</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => {
                const total = STATUS_META.reduce((n, s) => n + g[s.key], 0)
                return (
                  <tr key={g.key} className="border-t border-border-subtle text-text">
                    <th scope="row" className="py-2 pr-3 text-left font-medium">{g.title}</th>
                    {STATUS_META.map((s) => (
                      <td key={s.key} className="px-2 py-2 text-right text-text-2">{g[s.key]}</td>
                    ))}
                    <td className="py-2 pl-2 text-right text-text-2">{percent(g.done, total)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          {groups.map((g) => {
            const total = STATUS_META.reduce((n, s) => n + g[s.key], 0)
            return (
              <div key={g.key} className="grid grid-cols-[120px_minmax(0,1fr)_80px] items-center gap-3.5">
                <span className="truncate text-[13.5px] font-medium text-text">{g.title}</span>
                <StatusBar counts={g} label={g.title} className="h-3.5" />
                <span className="text-right text-[12.5px] text-text-2 tabular-nums">{percent(g.done, total)} done</span>
              </div>
            )
          })}
        </div>
      )}
      <p className="text-xs text-text-3">Cards by column status. Hover a segment for its count.</p>
    </section>
  )
}

/** One value of the address, so that a view can be linked and survives a reload. */

import { useCallback } from "react";
import { useSearchParams } from "react-router";

/** Read a value of the query, and a way to change it. An empty value leaves the address clean. */
export function useParam(name: string): [string, (value: string) => void] {
  const [search, setSearch] = useSearchParams();
  const set = useCallback(
    (value: string) =>
      setSearch(
        (before) => {
          const next = new URLSearchParams(before);
          if (value) {
            next.set(name, value);
          } else {
            next.delete(name);
          }
          return next;
        },
        { replace: true },
      ),
    [name, setSearch],
  );
  return [search.get(name) ?? "", set];
}

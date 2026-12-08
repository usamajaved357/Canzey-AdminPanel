import { useEffect, useMemo, useState } from 'react';

/**
 * Client-side paging for a list that is already loaded.
 * `resetKey` changes (tab, search, sort) send the list back to page 1.
 */
export default function usePaged(list, resetKey, initialPerPage = 25) {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(initialPerPage);

  useEffect(() => { setPage(1); }, [resetKey, perPage]);

  // Deleting the last row of the last page must not leave an empty page behind.
  const pages = Math.max(1, Math.ceil(list.length / perPage));
  useEffect(() => { if (page > pages) setPage(pages); }, [page, pages]);

  const rows = useMemo(() => list.slice((page - 1) * perPage, page * perPage), [list, page, perPage]);

  return {
    rows,
    pager: { total: list.length, page: Math.min(page, pages), perPage, onPage: setPage, onPerPage: setPerPage },
  };
}

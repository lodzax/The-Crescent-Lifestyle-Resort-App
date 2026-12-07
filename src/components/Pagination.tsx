import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

const PAGE_SIZES = [10, 25, 50, 100];

// Slices `items` into pages. `resetKey` should change whenever filters/search change so the view returns to page 1.
export function usePagination<T>(items: T[], resetKey: string, storageKey: string, defaultSize = 10) {
  const [pageSize, setPageSizeState] = useState<number>(() => {
    try {
      const v = parseInt(localStorage.getItem(storageKey) || '', 10);
      return PAGE_SIZES.includes(v) ? v : defaultSize;
    } catch { return defaultSize; }
  });
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => { setPage(1); }, [resetKey, pageSize]);

  const setPageSize = (n: number) => {
    setPageSizeState(n);
    try { localStorage.setItem(storageKey, String(n)); } catch { /* storage unavailable */ }
  };

  const start = (safePage - 1) * pageSize;
  return {
    pageItems: items.slice(start, start + pageSize),
    page: safePage,
    setPage,
    pageSize,
    setPageSize,
    totalPages,
    total: items.length,
  };
}

type PaginationProps = {
  page: number;
  totalPages: number;
  pageSize: number;
  total: number;
  onPageChange: (p: number) => void;
  onPageSizeChange: (n: number) => void;
  label?: string;
};

export default function Pagination({ page, totalPages, pageSize, total, onPageChange, onPageSizeChange, label = 'items' }: PaginationProps) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  // Compact page list: first, last, current +/- 1, with ellipses
  const pages: (number | '…')[] = [];
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - page) <= 1) pages.push(p);
    else if (pages[pages.length - 1] !== '…') pages.push('…');
  }

  const nav = 'p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer';
  return (
    <nav aria-label="Pagination" className="flex flex-col sm:flex-row items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200/70 shadow-sm text-xs text-slate-600">
      <div className="flex items-center gap-3">
        <span>Showing <strong className="text-slate-800">{from}-{to}</strong> of <strong className="text-slate-800">{total}</strong> {label}</span>
        <label className="flex items-center gap-1">
          <span className="text-slate-500">Rows</span>
          <select
            value={pageSize}
            onChange={e => onPageSizeChange(parseInt(e.target.value, 10))}
            aria-label="Rows per page"
            className="text-xs py-1 px-1.5 rounded-lg border border-slate-200 bg-white cursor-pointer"
          >
            {PAGE_SIZES.map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <div className="flex items-center gap-1">
        <button className={nav} onClick={() => onPageChange(1)} disabled={page === 1} aria-label="First page"><ChevronsLeft className="h-3.5 w-3.5" /></button>
        <button className={nav} onClick={() => onPageChange(page - 1)} disabled={page === 1} aria-label="Previous page"><ChevronLeft className="h-3.5 w-3.5" /></button>
        {pages.map((p, i) => p === '…'
          ? <span key={`e${i}`} className="px-1 text-slate-400">…</span>
          : (
            <button
              key={p}
              onClick={() => onPageChange(p)}
              aria-current={p === page ? 'page' : undefined}
              aria-label={`Page ${p}`}
              className={`min-w-[28px] py-1 px-1.5 rounded-lg border font-bold cursor-pointer ${p === page ? 'bg-brand-800 text-gold-100 border-brand-800' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'}`}
            >{p}</button>
          ))}
        <button className={nav} onClick={() => onPageChange(page + 1)} disabled={page === totalPages} aria-label="Next page"><ChevronRight className="h-3.5 w-3.5" /></button>
        <button className={nav} onClick={() => onPageChange(totalPages)} disabled={page === totalPages} aria-label="Last page"><ChevronsRight className="h-3.5 w-3.5" /></button>
      </div>
    </nav>
  );
}

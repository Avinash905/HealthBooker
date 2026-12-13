import type { ReactNode } from 'react';
import { useMediaQuery } from '@/lib/hooks';
import { cn } from '@/lib/utils';

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
}

interface Props<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  /** Buttons for the row. They get their own column on wide screens and sit under the card on phones. */
  actions?: (row: T) => ReactNode;
  /** Names the table for screen readers. */
  label: string;
}

/** A table on wide screens and cards below that, so nothing needs sideways scrolling. */
export function DataTable<T>({ rows, columns, rowKey, actions, label }: Props<T>) {
  const wide = useMediaQuery('(min-width: 1280px)');

  if (!wide) {
    const [title, ...rest] = columns;
    return (
      <ul className="grid grid-cols-1 items-start gap-3 md:grid-cols-2" aria-label={label}>
        {rows.map((row) => (
          <li key={rowKey(row)} className="card min-w-0 p-4 wrap-break-word">
            <div className="font-semibold">{title!.cell(row)}</div>
            <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-1.5 text-sm">
              {rest.map((column) => (
                <div key={column.header} className="contents">
                  <dt className="text-muted">{column.header}</dt>
                  <dd className="min-w-0">{column.cell(row)}</dd>
                </div>
              ))}
            </dl>
            {actions && <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">{actions(row)}</div>}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{label}</caption>
        <thead className="border-b bg-sunken text-muted">
          <tr>
            {columns.map((column) => (
              <th key={column.header} scope="col" className={cn('px-3 py-3 font-semibold', column.className)}>
                {column.header}
              </th>
            ))}
            {actions && (
              <th scope="col" className="px-3 py-3 text-right font-semibold">
                Actions
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row) => (
            <tr key={rowKey(row)} className="hover:bg-sunken/50">
              {columns.map((column) => (
                <td key={column.header} className={cn('px-3 py-3 align-middle', column.className)}>
                  {column.cell(row)}
                </td>
              ))}
              {actions && (
                <td className="px-3 py-3">
                  <div className="flex min-w-56 flex-wrap justify-end gap-2">{actions(row)}</div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

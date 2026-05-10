import type { ReactNode } from "react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";

export interface DataTableColumn<TItem> {
  key: string;
  header: ReactNode;
  className?: string;
  render: (item: TItem) => ReactNode;
}

interface DataTableProps<TItem> {
  columns: DataTableColumn<TItem>[];
  rows: TItem[];
  getRowKey: (item: TItem) => string;
}

export function DataTable<TItem>({
  columns,
  rows,
  getRowKey
}: DataTableProps<TItem>) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface-strong shadow-[0_16px_32px_rgba(7,19,33,0.06)]">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((column) => (
                <TableHead key={column.key} className={column.className}>
                  {column.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={getRowKey(row)}>
                {columns.map((column) => (
                  <TableCell key={column.key} className={column.className}>
                    {column.render(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

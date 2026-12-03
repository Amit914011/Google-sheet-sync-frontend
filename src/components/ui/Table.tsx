import * as React from "react";

function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

export function Table({ className, children, ...props }: React.HTMLAttributes<HTMLTableElement> & { children?: React.ReactNode }) {
  return (
    <div className="w-full overflow-auto">
      <table className={cn("w-full caption-bottom text-sm", className)} {...props}>
        {children}
      </table>
    </div>
  );
}

export function TableHeader({ className, children, ...props }: React.HTMLAttributes<HTMLTableSectionElement> & { children?: React.ReactNode }) {
  return (
    <thead className={cn("[&_tr]:border-b", className)} {...props}>
      {children}
    </thead>
  );
}

export function TableBody({ className, children, ...props }: React.HTMLAttributes<HTMLTableSectionElement> & { children?: React.ReactNode }) {
  return (
    <tbody className={cn("[&_tr:last-child]:border-0", className)} {...props}>
      {children}
    </tbody>
  );
}

export function TableFooter({ className, children, ...props }: React.HTMLAttributes<HTMLTableSectionElement> & { children?: React.ReactNode }) {
  return (
    <tfoot className={cn("[&_tr]:border-b font-medium text-gray-600", className)} {...props}>
      {children}
    </tfoot>
  );
}

export function TableRow({ className, children, ...props }: React.HTMLAttributes<HTMLTableRowElement> & { children?: React.ReactNode }) {
  return (
    <tr className={cn("app-table-row border-b transition-colors data-[state=selected]:bg-indigo-50", className)} {...props}>
      {children}
    </tr>
  );
}

export function TableHead({ className, children, ...props }: React.HTMLAttributes<HTMLTableCellElement> & { children?: React.ReactNode }) {
  return (
    <th className={cn("text-left font-semibold text-gray-600", className)} {...props}>
      {children}
    </th>
  );
}

export function TableCell({ className, children, ...props }: React.HTMLAttributes<HTMLTableCellElement> & { children?: React.ReactNode }) {
  return (
    <td className={cn("p-4 align-middle", className)} {...props}>
      {children}
    </td>
  );
}

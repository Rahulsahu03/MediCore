import * as React from 'react'

export interface TableProps extends React.HTMLAttributes<HTMLTableElement> {
  children?: React.ReactNode
}

export const Table = React.forwardRef<HTMLTableElement, TableProps>(
  ({ className, children, ...props }, ref) => (
    <table
      ref={ref}
      className={'w-full text-sm text-left rtl:text-right text-gray-500 ' + (className ?? '')}
      {...props}
    >
      {children}
    </table>
  )
)
Table.displayName = 'Table'

export interface TableHeaderProps extends React.HTMLAttributes<HTMLTableSectionElement> {
  children?: React.ReactNode
}

export const TableHeader = React.forwardRef<
  HTMLTableSectionElement,
  TableHeaderProps
>(({ className, children, ...props }, ref) => (
  <thead
    ref={ref}
    className={['text-xs uppercase text-gray-400', className ? className : ''].join(' ')}
    {...props}
  >
    {children}
  </thead>
))
TableHeader.displayName = 'TableHeader'

export interface TableBodyProps extends React.HTMLAttributes<HTMLTableSectionElement> {
  children?: React.ReactNode
}

export const TableBody = React.forwardRef<
  HTMLTableSectionElement,
  TableBodyProps
>(({ className, children, ...props }, ref) => (
  <tbody
    ref={ref}
    className={['text-gray-600 [&_tr]:last:border-b-0', className ? className : ''].join(' ')}
    {...props}
  >
    {children}
  </tbody>
))
TableBody.displayName = 'TableBody'

export interface TableRowProps extends React.HTMLAttributes<HTMLTableRowElement> {
  children?: React.ReactNode
}

export const TableRow = React.forwardRef<HTMLTableRowElement, TableRowProps>(
  ({ className, children, ...props }, ref) => (
    <tr
      ref={ref}
      className={['border-b border-gray-100', className ? className : ''].join(' ')}
      {...props}
    >
      {children}
    </tr>
  )
)
TableRow.displayName = 'TableRow'

export interface TableHeadProps extends React.HTMLAttributes<HTMLTableCellElement> {
  children?: React.ReactNode
}

export const TableHead = React.forwardRef<HTMLTableCellElement, TableHeadProps>(
  ({ className, children, ...props }, ref) => (
    <th
      ref={ref}
      className={[
        'px-6 py-3 font-medium text-gray-900 whitespace-nowrap',
        className ? className : '',
      ].join(' ')}
      {...props}
    >
      {children}
    </th>
  )
)
TableHead.displayName = 'TableHead'

export interface TableCellProps extends React.HTMLAttributes<HTMLTableCellElement> {
  children?: React.ReactNode
}

export const TableCell = React.forwardRef<HTMLTableCellElement, TableCellProps>(
  ({ className, children, ...props }, ref) => (
    <td
      ref={ref}
      className={['px-6 py-4', className ? className : ''].join(' ')}
      {...props}
    >
      {children}
    </td>
  )
)
TableCell.displayName = 'TableCell'

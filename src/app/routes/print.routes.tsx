import type { RouteObject } from 'react-router-dom'
import { Navigate } from 'react-router-dom'
import { AdminAuthGuard } from '@/app/guards/AdminAuthGuard'
import { PermissionRoute } from '@/app/guards/PermissionRoute'
import { PrintLayout } from './lazy-layouts'
import {
  PrintReportPage,
  PrintPurchaseA4Page,
  PrintSaleA4Page,
  PrintSaleGiftLabelPage,
  PrintSalePosPage,
  PrintSalesReportPage,
  PrintExchangeReceiptPage,
  PrintPartyLedgerPage,
  PublicInvoicePage,
  withSuspense,
} from './lazy'

/** Authenticated print routes — require session + sales/reports read. */
export const printRoutes: RouteObject = {
  path: '/print',
  element: <AdminAuthGuard />,
  children: [
    {
      element: withSuspense(PrintLayout),
      children: [
        { path: 'orders/*', element: <Navigate to="/sales" replace /> },
        {
          element: <PermissionRoute permission="sales.read" />,
          children: [
            { path: 'sales/report', element: withSuspense(PrintSalesReportPage) },
            { path: 'sales/:id/a4', element: withSuspense(PrintSaleA4Page) },
            { path: 'sales/:id/pos', element: withSuspense(PrintSalePosPage) },
            { path: 'sales/:id/gift-label', element: withSuspense(PrintSaleGiftLabelPage) },
          ],
        },
        {
          element: <PermissionRoute permission="purchases.read" />,
          children: [{ path: 'purchases/:id/a4', element: withSuspense(PrintPurchaseA4Page) }],
        },
        {
          element: <PermissionRoute permission="exchange.read" />,
          children: [
            { path: 'exchanges/:id', element: withSuspense(PrintExchangeReceiptPage) },
          ],
        },
        {
          element: <PermissionRoute permission={['reports.read', 'reports.print']} />,
          children: [{ path: 'reports/:reportType', element: withSuspense(PrintReportPage) }],
        },
        {
          element: <PermissionRoute permission={['customers.read', 'suppliers.read']} />,
          children: [
            {
              path: 'parties/:partyType/:id/ledger',
              element: withSuspense(PrintPartyLedgerPage),
            },
          ],
        },
      ],
    },
  ],
}

/** Tokenized public invoice — no staff session required. */
export const publicInvoiceRoute: RouteObject = {
  path: '/public/invoice/:secureToken',
  element: withSuspense(PublicInvoicePage),
}

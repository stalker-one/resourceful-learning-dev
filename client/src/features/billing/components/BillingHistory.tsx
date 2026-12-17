import { IoDocumentText, IoDownloadOutline, IoOpenOutline } from 'react-icons/io5';
import { Badge, Card, cx } from '../../../ui';
import { formatDate, formatMoney } from '../presentation';
import { InvoiceRowsSkeleton } from './BillingSkeleton';
import type { BillingInvoice } from '../types';
import styles from '../Billing.module.css';

function statusTone(invoice: BillingInvoice): 'success' | 'warn' | 'danger' | 'neutral' {
  if (invoice.paid) return 'success';
  if (invoice.status === 'open') return 'warn';
  if (invoice.status === 'uncollectible') return 'danger';
  return 'neutral';
}

function statusLabel(invoice: BillingInvoice): string {
  if (invoice.paid) return 'Paid';
  if (invoice.status === 'open') return 'Due';
  if (invoice.status === 'void') return 'Void';
  if (invoice.status === 'draft') return 'Draft';
  if (invoice.status === 'uncollectible') return 'Unpaid';
  return invoice.status || 'Unknown';
}

/**
 * Every payment, newest first, each one linked to Stripe's own invoice page and PDF.
 *
 * The amounts and the documents are Stripe's — nothing here is reconstructed from our mirror,
 * because an invoice is a financial record and a close approximation of one is worse than a link
 * to the real thing. An account that has never been charged is told exactly that rather than
 * shown an empty table.
 */
export function BillingHistory({
  invoices,
  loading,
  emptyNote,
}: {
  invoices: BillingInvoice[];
  loading: boolean;
  emptyNote: string;
}) {
  return (
    <Card as="section" aria-label="Billing history">
      <div className={styles.historyHead}>
        <div className={styles.panelHead}>
          <span className={cx(styles.panelIcon, styles.iconDoc)} aria-hidden>
            <IoDocumentText />
          </span>
          <div>
            <h2 className={styles.panelTitle}>Billing history</h2>
            <p className={styles.panelSub}>Your payments and invoices.</p>
          </div>
        </div>
      </div>

      {loading ? (
        <InvoiceRowsSkeleton />
      ) : invoices.length === 0 ? (
        <p className={styles.empty}>{emptyNote}</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Description</th>
                <th scope="col">Status</th>
                <th scope="col" className={styles.numeric}>
                  Amount
                </th>
                <th scope="col">
                  <span className="sr-only">Invoice</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((invoice) => (
                <tr key={invoice.id}>
                  <td>{formatDate(invoice.date)}</td>
                  <td>
                    {invoice.description}
                    {invoice.number ? ` · ${invoice.number}` : ''}
                  </td>
                  <td>
                    <Badge tone={statusTone(invoice)}>{statusLabel(invoice)}</Badge>
                  </td>
                  <td className={styles.numeric}>
                    {formatMoney({ amount: invoice.amount, currency: invoice.currency })}
                  </td>
                  <td>
                    {invoice.pdfUrl ? (
                      <a
                        className={styles.invoiceLink}
                        href={invoice.pdfUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        <IoDownloadOutline aria-hidden /> PDF
                      </a>
                    ) : invoice.hostedUrl ? (
                      <a
                        className={styles.invoiceLink}
                        href={invoice.hostedUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        <IoOpenOutline aria-hidden /> View
                      </a>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

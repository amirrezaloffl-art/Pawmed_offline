import { createPortal } from 'react-dom'
import { usePrefs } from '../../lib/prefs.jsx'
import { fmtToman, ownerName, speciesLabel } from '../../lib/format.js'
import { PhoneText } from '../../components/PhoneText.jsx'

/** Off-screen print sheet for a saved invoice (revealed only by @media print). */
export function InvoicePrint({ invoice, pet, owner, settings }) {
  const { t, fmt, dir } = usePrefs()
  if (!invoice) return null
  const s = settings || {}
  const items = invoice.lineItems || []
  const subtotal = items.reduce((a, l) => a + (l.qty || 0) * (l.unitPrice || 0), 0)
  const discount = subtotal - (invoice.grandTotal || 0)

  const cell = { padding: '7px 8px', borderBottom: '1px solid #e3e8ef', fontSize: 13 }
  const th = { ...cell, textAlign: dir === 'rtl' ? 'right' : 'left', color: '#55636f', fontWeight: 600, borderBottom: '2px solid #d5dce5', textTransform: 'uppercase', fontSize: 11 }
  const num = { textAlign: dir === 'rtl' ? 'left' : 'right', fontVariantNumeric: 'tabular-nums' }

  return createPortal(
    <div className="print-sheet" dir={dir} style={{ color: '#15202e', background: '#fff', fontFamily: 'inherit', padding: 8 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, borderBottom: '2px solid #15202e', paddingBottom: 14, marginBottom: 18 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {s.clinicLogo ? <img src={s.clinicLogo} alt="" style={{ height: 54, width: 54, objectFit: 'contain' }} /> : null}
          <div>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{s.clinicName || 'PawMed'}</div>
            {s.clinicAddress ? <div style={{ fontSize: 12, color: '#55636f' }}>{s.clinicAddress}</div> : null}
            {s.clinicPhone ? <div style={{ fontSize: 12, color: '#55636f' }}><PhoneText value={s.clinicPhone} /></div> : null}
          </div>
        </div>
        <div style={{ textAlign: dir === 'rtl' ? 'left' : 'right' }}>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{t('Invoice')}</div>
          <div style={{ fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>{invoice.invoiceNumber}</div>
          <div style={{ fontSize: 12, color: '#55636f' }}>{fmt(invoice.dateIso, { mode: 'long' })}</div>
        </div>
      </div>

      {/* Bill to */}
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 24, marginBottom: 16, fontSize: 13 }}>
        <div>
          <div style={{ fontSize: 11, textTransform: 'uppercase', color: '#8b96a3', fontWeight: 600, marginBottom: 3 }}>{t('Owner')}</div>
          <div style={{ fontWeight: 600 }}>{ownerName(owner) || '—'}</div>
          {owner?.phone ? <div style={{ color: '#55636f' }}><PhoneText value={owner.phone} /></div> : null}
        </div>
        <div style={{ textAlign: dir === 'rtl' ? 'left' : 'right' }}>
          <div style={{ fontSize: 11, textTransform: 'uppercase', color: '#8b96a3', fontWeight: 600, marginBottom: 3 }}>{t('Patient')}</div>
          <div style={{ fontWeight: 600 }}>{pet?.name || '—'}</div>
          {pet ? <div style={{ color: '#55636f' }}>{speciesLabel(pet.species)}{pet.breed ? ` · ${pet.breed}` : ''}</div> : null}
        </div>
      </div>

      {/* Line items */}
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 16 }}>
        <thead>
          <tr>
            <th style={th}>{t('Item')}</th>
            <th style={{ ...th, ...num }}>{t('Qty')}</th>
            <th style={{ ...th, ...num }}>{t('Unit price')}</th>
            <th style={{ ...th, ...num }}>{t('Total')}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((l, i) => (
            <tr key={i}>
              <td style={cell}>{l.name}</td>
              <td style={{ ...cell, ...num }}>{l.qty}</td>
              <td style={{ ...cell, ...num }}>{fmtToman(l.unitPrice)}</td>
              <td style={{ ...cell, ...num }}>{fmtToman((l.qty || 0) * (l.unitPrice || 0))}</td>
            </tr>
          ))}
          {items.length === 0 && <tr><td style={cell} colSpan={4}>—</td></tr>}
        </tbody>
      </table>

      {/* Totals */}
      <div style={{ marginInlineStart: 'auto', width: 260, fontSize: 13 }}>
        <Row label={t('Subtotal')} value={fmtToman(subtotal)} />
        {discount > 0 && <Row label={t('Discount')} value={`− ${fmtToman(discount)}`} />}
        <Row label={t('Grand total')} value={fmtToman(invoice.grandTotal)} strong />
        <Row label={t('Paid')} value={fmtToman(invoice.amountPaid)} />
        <Row label={t('Balance')} value={fmtToman(invoice.balance)} strong />
        <div style={{ textAlign: dir === 'rtl' ? 'left' : 'right', marginTop: 4, fontSize: 12, color: '#55636f' }}>{t('Status')}: {t(invoice.paymentStatus)}</div>
      </div>
    </div>,
    document.body,
  )
}

function Row({ label, value, strong }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderTop: strong ? '1px solid #d5dce5' : 'none', fontWeight: strong ? 700 : 400 }}>
      <span style={{ color: '#55636f' }}>{label}</span>
      <span style={{ fontVariantNumeric: 'tabular-nums' }}>{value}</span>
    </div>
  )
}

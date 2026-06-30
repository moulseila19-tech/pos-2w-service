import './ReceiptTemplate.css';
import dayjs from 'dayjs';

const DEFAULT_KHR_RATE = 4100;

export default function ReceiptTemplate({ sale, khrRate = DEFAULT_KHR_RATE, shopName = 'Spa & Wellness' }) {
  if (!sale) return null;

  const totalUsd = parseFloat(sale.totalAmount || 0);
  const totalKhr = Math.round(totalUsd * khrRate);
  const changeUsd = parseFloat(sale.changeAmount || 0);
  const changeKhr = Math.round(changeUsd * khrRate);

  return (
    <div className="receipt" id="receipt-print">
      <div className="shop-name">{shopName}</div>
      <div className="shop-sub">Thank you for your visit!</div>
      <div className="divider" />

      <div className="row">
        <span>Receipt #</span>
        <span>{sale.saleNumber}</span>
      </div>
      <div className="row">
        <span>Date</span>
        <span>{dayjs(sale.saleDate).format('DD/MM/YYYY HH:mm')}</span>
      </div>
      {sale.customerName && (
        <div className="row">
          <span>Customer</span>
          <span>{sale.customerName}</span>
        </div>
      )}
      {sale.cashierName && (
        <div className="row">
          <span>Cashier</span>
          <span>{sale.cashierName}</span>
        </div>
      )}

      <div className="divider" />

      {(sale.items || []).map((item, i) => (
        <div key={i}>
          <div>{item.productName}</div>
          <div className="row">
            <span style={{ paddingLeft: 8 }}>{item.quantity} x ${Number(item.unitPrice).toFixed(2)}</span>
            <span>${Number(item.lineTotal).toFixed(2)}</span>
          </div>
        </div>
      ))}

      <div className="divider" />

      {parseFloat(sale.discountAmount) > 0 && (
        <div className="row">
          <span>Discount</span>
          <span>-${Number(sale.discountAmount).toFixed(2)}</span>
        </div>
      )}

      <div className="row total-row">
        <span>TOTAL</span>
        <span>${totalUsd.toFixed(2)}</span>
      </div>
      <div className="row khr-row">
        <span></span>
        <span>≈ {totalKhr.toLocaleString()} ៛</span>
      </div>

      {parseFloat(sale.amountTendered) > 0 && (
        <>
          <div className="row">
            <span>Paid (USD)</span>
            <span>${Number(sale.amountTendered).toFixed(2)}</span>
          </div>
          <div className="row">
            <span>Change</span>
            <span>${changeUsd.toFixed(2)} / {changeKhr.toLocaleString()} ៛</span>
          </div>
        </>
      )}

      <div className="divider" />
      <div className="footer">
        សូមអរគុណ! / Thank you!<br />
        Please come again
      </div>
    </div>
  );
}

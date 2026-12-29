/**
 * Email ke admin saat ada pesanan baru (travel & rental).
 * Gagal kirim tidak pernah menggagalkan pesanan.
 */
import { getCloudflareContext } from '@opennextjs/cloudflare';

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function notifyAdminNewOrder(jenis: 'Travel' | 'Rental', order: object): void {
  const task = send(jenis, order as Record<string, unknown>)
    .catch(e => console.error('[NOTIF-ADMIN]', e));
  // Workers: biarkan selesai setelah respons dikirim, agar pelanggan tidak menunggu
  try { getCloudflareContext().ctx.waitUntil(task); } catch { /* di luar Workers */ }
}

async function send(jenis: string, o: Record<string, unknown>) {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.EMAIL_ADMIN || 'cs@bengkulutravel.com';
  if (!key) throw new Error('RESEND_API_KEY belum diisi');

  const rows: [string, unknown][] = [
    ['No. Pesanan', o.id], ['Nama', o.name], ['No. HP', o.phone], ['Email', o.email],
    ['Rute / Mobil', o.route ?? o.carName], ['Tanggal', o.date ?? o.startDate], ['Jam', o.departureTime],
    ['Penumpang', o.passengers], ['Jemput', o.pickup ?? o.pickupAddress], ['Antar ke', o.dropoff],
    ['Pembayaran', o.paymentMethod],
    ['Total', typeof o.total === 'number' ? 'Rp ' + o.total.toLocaleString('id-ID') : o.total],
  ];
  const html = `<h2>Pesanan ${esc(jenis)} Baru</h2><table cellpadding="6">${rows
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `<tr><td><b>${esc(k)}</b></td><td>${esc(v)}</td></tr>`)
    .join('')}</table><p>Buka dashboard admin untuk konfirmasi.</p>`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: `Travel Bengkulu <${process.env.EMAIL_FROM || 'noreply@bengkulutravel.com'}>`,
      to: [to],
      subject: `Pesanan ${jenis} baru - ${String(o.id)}`,
      html,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

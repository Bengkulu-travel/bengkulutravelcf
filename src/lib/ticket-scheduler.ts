/**
 * lib/ticket-scheduler.ts
 *
 * Pengiriman tiket (email + PDF ber-QR) TERJADWAL otomatis.
 *
 * Aturan:
 *   1. Tombol "Konfirmasi" admin TIDAK mengirim tiket — hanya mengubah status
 *      (+ menandai pesanan `ticketScheduled`).
 *   2. Tiket dikirim otomatis TICKET_SEND_DELAY_HOURS (2 jam) setelah jadwal keberangkatan (WIB).
 *      Rute tanpa jam keberangkatan: 2 jam setelah pesanan masuk (createdAt).
 *   3. Berlaku sama untuk pesanan yang dikonfirmasi manual maupun otomatis.
 *
 * Pesanan yang berhak dikirimi tiket (selain syarat: punya email valid, belum cancelled,
 * belum terkirim):
 *   - status 'success' yang dikonfirmasi lewat tombol admin versi baru (ticketScheduled) atau
 *     auto-konfirmasi tunai (autoConfirmed) — pesanan lama yang sudah dikonfirmasi manual
 *     dianggap SUDAH menerima tiket (perilaku lama) sehingga tidak dikirim ulang;
 *   - status 'pending' dengan pembayaran TUNAI (tunai dianggap lunas; lihat lib/auto-confirm.ts).
 *     QRIS yang belum dikonfirmasi admin TIDAK pernah dikirimi tiket.
 *
 * Anti-duplikasi berlapis (pola sama dengan cron ulasan):
 *   a. Lock Redis `ticket_email_lock:{id}` (SET NX, TTL 8 hari)
 *   b. Flag `ticketEmailSent` di data pesanan (dibaca ulang tepat sebelum kirim)
 *   c. Website 2 gagal → lock dilepas, dicoba lagi pada eksekusi berikutnya
 */
import { getRedis, getOrdersCreatedSince, getOrderById, type Order } from '@/lib/orders';
import { callPdfService } from '@/lib/pdf-service';
import { issueTicket } from '@/lib/tickets';

export const TICKET_SEND_DELAY_HOURS = 2;   // ubah ke 1 jika ingin 1 jam setelah jadwal
export const TICKET_MAX_LATE_DAYS = 7;      // jangan kirim tiket untuk jadwal yang sudah > 7 hari lalu
const SCAN_WINDOW_DAYS = 60;                // pesanan dibuat ≤ 60 hari lalu dipindai
const MAX_PER_RUN = 10;                     // batas kirim per eksekusi (PDF + Resend ±2 req/detik)
const SEND_GAP_MS = 600;
const LOCK_TTL_SEC = 8 * 24 * 3600;
const HOUR = 3_600_000;
const DAY = 86_400_000;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// ─────────────────────────────────────────────
// Sanitasi teks subjek email
// ─────────────────────────────────────────────
export function sanitize(text: string): string {
  return (text || '')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/–/g, '-')
    .replace(/—/g, '-')
    .replace(/\u2018/g, "'").replace(/\u2019/g, "'")
    .replace(/\u201C/g, '"').replace(/\u201D/g, '"')
    .replace(/…/g, '...')
    .replace(/[^\x00-\xFF]/g, '');
}


// ─────────────────────────────────────────────
// Kapan tiket harus dikirim
// ─────────────────────────────────────────────
function toWib(date: string, hh: number, mm: number): Date | null {
  if (!DATE_RE.test(date) || hh > 23 || mm > 59) return null;
  const d = new Date(`${date}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+07:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Jam keberangkatan (WIB) bila ada. Rental: tanggal & jam AMBIL (awal sewa). null = tidak ada jam. */
function getDepartureTime(order: Order): Date | null {
  const dep = (order.departureTime || '').trim();
  const isRental = order.routeId === 'rental' || order.id.startsWith('RNT-');
  const t = isRental
    ? /Ambil pukul\s+(\d{1,2})[:.](\d{2})/.exec(dep)
    : /(\d{1,2})[:.](\d{2})/.exec(dep);
  return t ? toWib(order.date, +t[1], +t[2]) : null;
}

/** Waktu tiket mulai boleh dikirim: jadwal + 2 jam; tanpa jam → waktu pesanan masuk + 2 jam. */
export function getTicketDueAt(order: Order): Date | null {
  const base = getDepartureTime(order) ?? new Date(order.createdAt);
  if (Number.isNaN(base.getTime())) return null;
  return new Date(base.getTime() + TICKET_SEND_DELAY_HOURS * HOUR);
}

export function isTicketDue(order: Order, now = Date.now()): boolean {
  if (order.status === 'cancelled' || order.ticketEmailSent === true) return false;
  if (!EMAIL_RE.test((order.email || '').trim())) return false;

  const eligibleStatus =
    (order.status === 'success' && (order.ticketScheduled === true || order.autoConfirmed === true)) ||
    (order.status === 'pending' && order.paymentMethod === 'tunai');
  if (!eligibleStatus) return false;

  const due = getTicketDueAt(order);
  if (!due) return false;
  const t = due.getTime();
  return now >= t && t >= now - TICKET_MAX_LATE_DAYS * DAY;
}

/** Tandai pesanan dikonfirmasi lewat tombol admin → ikut jadwal kirim tiket. */
export async function markTicketScheduled(id: string): Promise<void> {
  const redis = getRedis();
  const raw = await redis.get(`order:${id}`);
  if (!raw) return;
  const order = JSON.parse(raw) as Order;
  if (order.ticketScheduled === true) return;
  await redis.set(`order:${id}`, JSON.stringify({ ...order, ticketScheduled: true }));
}

export async function markTicketEmailSent(id: string): Promise<void> {
  const redis = getRedis();
  const raw = await redis.get(`order:${id}`);
  if (!raw) return;
  const order = JSON.parse(raw) as Order;
  await redis.set(
    `order:${id}`,
    JSON.stringify({ ...order, ticketEmailSent: true, ticketEmailSentAt: new Date().toISOString() })
  );
}

// ─────────────────────────────────────────────
// Kirim tiket yang sudah waktunya
// ─────────────────────────────────────────────
export interface SendDueTicketsStats {
  scanned: number;
  eligible: number;
  sent: number;
  failed: number;
  skippedLocked: number;
}

export async function sendDueTickets(now = Date.now()): Promise<SendDueTicketsStats> {
  const stats: SendDueTicketsStats = { scanned: 0, eligible: 0, sent: 0, failed: 0, skippedLocked: 0 };
  const redis = getRedis();

  const orders = await getOrdersCreatedSince(now - SCAN_WINDOW_DAYS * DAY, 500);
  stats.scanned = orders.length;
  const due = orders.filter(o => isTicketDue(o, now));
  stats.eligible = due.length;

  for (const candidate of due.slice(0, MAX_PER_RUN)) {
    const lockKey = `ticket_email_lock:${candidate.id}`;
    // (a) Lock atomik — hanya satu eksekusi yang lolos
    const locked = await redis.set(lockKey, String(now), 'EX', LOCK_TTL_SEC, 'NX');
    if (locked !== 'OK') { stats.skippedLocked++; continue; }

    try {
      // (b) Baca ulang data terbaru & cek ulang syarat tepat sebelum kirim
      const fresh = await getOrderById(candidate.id);
      if (!fresh || !isTicketDue(fresh, now)) {
        await redis.del(lockKey).catch(() => undefined); // belum/ tidak berhak → jangan tahan lock
        continue;
      }

      // Kunci tetap per pesanan: retry setelah timeout tidak menghasilkan email ganda
      await callPdfService('ticket', fresh, {
        ticket: await issueTicket(fresh),
        idempotencyKey: `ticket:${fresh.id}`,
      });

      stats.sent++;
      // Tandai terkirim. Bila gagal menulis, lock (8 hari) tetap mencegah kirim ulang.
      await markTicketEmailSent(fresh.id).catch(e =>
        console.error('[TICKET-SCHEDULER] email terkirim tapi gagal set flag:', fresh.id, e)
      );
    } catch (e) {
      // (c) Gagal kirim → lepas lock agar dicoba lagi pada eksekusi berikutnya
      stats.failed++;
      console.error('[TICKET-SCHEDULER] gagal kirim:', candidate.id, e);
      await redis.del(lockKey).catch(() => undefined);
    }
    await sleep(SEND_GAP_MS);
  }

  return stats;
}

/**
 * GET /api/cron/send-due-tickets
 *
 * Mengirim tiket (email + PDF ber-QR) yang sudah waktunya: 2 jam setelah jadwal keberangkatan,
 * atau 2 jam setelah pesanan masuk untuk rute tanpa jam keberangkatan. Aturan lengkap:
 * lib/ticket-scheduler.ts.
 *
 * Otorisasi: header `Authorization: Bearer <CRON_SECRET>` (sama seperti cron lain).
 * Dipanggil tiap 15 menit oleh cron-job.org / GitHub Actions.
 */
import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { sendDueTickets } from '@/lib/ticket-scheduler';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false; // fail closed

  const header = req.headers.get('authorization')?.trim() ?? '';
  const got = Buffer.from(header);
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) {
    // Petunjuk penyebab tanpa membocorkan isi kunci
    const header = req.headers.get('authorization')?.trim() ?? '';
    const penyebab = !process.env.CRON_SECRET?.trim()
      ? 'CRON_SECRET belum terbaca server (isi di runtime, bukan Build)'
      : !header
        ? 'Header Authorization tidak dikirim'
        : !header.startsWith('Bearer ')
          ? 'Nilai header harus diawali "Bearer " (dengan spasi)'
          : 'Kunci di header tidak sama dengan CRON_SECRET';
    return NextResponse.json({ error: 'Unauthorized', penyebab }, { status: 401 });
  }
  if (!process.env.RESEND_API_KEY?.trim()) {
    return NextResponse.json({ error: 'RESEND_API_KEY belum di-set' }, { status: 500 });
  }

  try {
    const stats = await sendDueTickets();
    console.log('[TICKET-CRON]', JSON.stringify(stats));
    return NextResponse.json({ ok: true, ...stats });
  } catch (e) {
    console.error('[TICKET-CRON] error:', e);
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : 'Unknown' },
      { status: 500 }
    );
  }
}

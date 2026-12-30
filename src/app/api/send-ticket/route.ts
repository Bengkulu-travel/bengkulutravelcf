/**
 * POST /api/send-ticket { orderId } — kirim tiket (admin session atau Bearer CRON_SECRET).
 */
import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { getSession } from '@/lib/auth';
import { getOrderById } from '@/lib/orders';
import { issueTicket } from '@/lib/tickets';
import { callPdfService } from '@/lib/pdf-service';
import { markTicketEmailSent } from '@/lib/ticket-scheduler';

function hasValidCronBearer(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;

  const authHeader = req.headers.get('authorization') ?? '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;

  const token = match[1].trim();
  const a = Buffer.from(token, 'utf8');
  const b = Buffer.from(secret, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  const authorized = (await getSession()) || hasValidCronBearer(req);
  if (!authorized) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { orderId } = await req.json();
    const order = orderId ? await getOrderById(orderId) : null;
    if (!order) {
      return NextResponse.json({ error: 'Pesanan tidak ditemukan' }, { status: 404 });
    }

    // Tunai dianggap lunas, sama seperti pengiriman otomatis
    const paid =
      order.status === 'success' ||
      (order.status === 'pending' && order.paymentMethod === 'tunai');
    if (!paid) {
      return NextResponse.json({ error: 'Pesanan belum dikonfirmasi' }, { status: 400 });
    }
    if (!order.email?.trim()) {
      return NextResponse.json({ error: 'Pelanggan tidak memiliki email' }, { status: 400 });
    }

    const r = await callPdfService('ticket', order, { ticket: await issueTicket(order) });
    // Tandai terkirim agar cron tidak mengirim ulang. Gagal menandai tidak membatalkan email.
    await markTicketEmailSent(order.id).catch((e) =>
      console.error('[SEND-TICKET] gagal menandai:', order.id, e)
    );

    return NextResponse.json({ success: true, sentTo: r.sentTo });
  } catch (e) {
    console.error('[SEND-TICKET]', e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Gagal mengirim tiket' },
      { status: 502 }
    );
  }
}

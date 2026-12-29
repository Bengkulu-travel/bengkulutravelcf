/**
 * POST /api/send-ticket { orderId } — kirim tiket (khusus admin; dulu terbuka tanpa login).
 */
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { getOrderById } from '@/lib/orders';
import { issueTicket } from '@/lib/tickets';
import { callPdfService } from '@/lib/pdf-service';

export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { orderId } = await req.json();
    const order = orderId ? await getOrderById(orderId) : null;
    if (!order) return NextResponse.json({ error: 'Pesanan tidak ditemukan' }, { status: 404 });
    if (order.status !== 'success') return NextResponse.json({ error: 'Pesanan belum dikonfirmasi' }, { status: 400 });
    if (!order.email?.trim()) return NextResponse.json({ error: 'Pelanggan tidak memiliki email' }, { status: 400 });
    const r = await callPdfService('ticket', order, { ticket: await issueTicket(order) });
    return NextResponse.json({ success: true, sentTo: r.sentTo });
  } catch (e) {
    console.error('[SEND-TICKET]', e);
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Gagal mengirim tiket' }, { status: 502 });
  }
}

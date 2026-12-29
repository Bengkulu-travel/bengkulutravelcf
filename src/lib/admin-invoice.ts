import { NextRequest, NextResponse } from 'next/server';
import { getSession } from './auth';
import { getOrderById } from './orders';
import { callPdfService } from './pdf-service';

export async function sendInvoiceRoute(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { orderId } = await req.json();
    const order = orderId ? await getOrderById(orderId) : null;
    if (!order) return NextResponse.json({ error: 'Pesanan tidak ditemukan' }, { status: 404 });
    if (!order.email?.trim()) return NextResponse.json({ error: 'Pelanggan tidak memiliki email' }, { status: 400 });
    const r = await callPdfService('invoice', order);
    return NextResponse.json({ success: true, message: `Invoice berhasil dikirim ke ${r.sentTo}`, pdfAttached: true });
  } catch (e) {
    console.error('[INVOICE]', e);
    return NextResponse.json({ error: 'Gagal kirim invoice: ' + (e instanceof Error ? e.message : 'Unknown') }, { status: 502 });
  }
}

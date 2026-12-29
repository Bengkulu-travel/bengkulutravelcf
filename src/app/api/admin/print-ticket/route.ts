/**
 * API: POST /api/admin/print-ticket
 * Generate PDF tiket untuk di-download admin (tanpa kirim email).
 *
 * Payload: { orderId: string }
 * Response: { pdf: string (base64), filename: string }
 *
 * Lokasi file: app/api/admin/print-ticket/route.ts
 */
import { NextRequest, NextResponse } from 'next/server';
import { getOrderById } from '@/lib/orders';
import { getSession } from '@/lib/auth';
import { callPdfService } from '@/lib/pdf-service';
import { issueTicket } from '@/lib/tickets';

// ─────────────────────────────────────────────
// POST Handler
// ─────────────────────────────────────────────
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { orderId } = await req.json();
    if (!orderId) {
      return NextResponse.json({ error: 'Order ID diperlukan' }, { status: 400 });
    }

    const order = await getOrderById(orderId);
    if (!order) {
      return NextResponse.json({ error: 'Pesanan tidak ditemukan' }, { status: 404 });
    }

    // QR verifikasi hanya untuk pesanan yang sudah dikonfirmasi; token sama saat cetak ulang
    const ticket = order.status === 'success' ? await issueTicket(order) : null;
    const r = await callPdfService('ticket', order, { ticket, delivery: 'return' });

    return NextResponse.json({ success: true, pdf: r.pdfBase64, filename: r.filename });

  } catch (error) {
    console.error('[PRINT TICKET] Error:', error);
    return NextResponse.json({
      error: 'Gagal generate tiket: ' + (error instanceof Error ? error.message : 'Unknown'),
    }, { status: 500 });
  }
}

/**
 * Klien RPC ke Website 2 (render PDF + kirim email). Autentikasi: API key + HMAC-SHA256.
 */
import { createHmac } from 'crypto';
import type { Order } from './orders';
import type { IssuedTicket } from './tickets';

export interface PdfResult {
  ok: boolean; docType: 'ticket' | 'invoice'; orderId?: string;
  sentTo?: string | null; messageId?: string | null; verificationCode?: string | null;
  filename?: string; pdfBase64?: string; error?: string;
}

export async function callPdfService(
  docType: 'ticket' | 'invoice',
  order: Order,
  opts: { ticket?: IssuedTicket | null; delivery?: 'email' | 'return'; idempotencyKey?: string } = {},
): Promise<PdfResult> {
  const base = process.env.PDF_SERVICE_URL?.replace(/\/$/, '');
  const apiKey = process.env.PDF_SERVICE_API_KEY;
  const secret = process.env.PDF_SERVICE_HMAC_SECRET;
  if (!base || !apiKey || !secret) throw new Error('Layanan PDF belum dikonfigurasi (PDF_SERVICE_*)');

  const path = `/api/internal/pdf-${docType}`;
  const body = JSON.stringify({
    orderId: order.id,
    docType,
    // Default per menit: klik ganda tidak mengirim dua email, kirim ulang tetap bisa
    idempotencyKey: opts.idempotencyKey ?? `${docType}:${order.id}:${Math.floor(Date.now() / 60_000)}`,
    delivery: opts.delivery ?? 'email',
    order: { ...order, email: order.email?.trim() || undefined },
    ticket: opts.ticket ?? null,
  });
  const ts = String(Math.floor(Date.now() / 1000));
  const signature = createHmac('sha256', secret).update(`${ts}.POST.${path}.${body}`).digest('hex');

  const res = await fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'x-timestamp': ts, 'x-signature': signature },
    body,
    cache: 'no-store',
    signal: AbortSignal.timeout(25_000),
  }).catch(e => { throw new Error(`Layanan PDF tidak bisa dihubungi: ${e.message}`); });

  const data = (await res.json().catch(() => null)) as PdfResult | null;
  if (!res.ok || !data?.ok) throw new Error(`Layanan PDF gagal (${res.status}): ${data?.error || 'respons tidak valid'}`);
  return data;
}

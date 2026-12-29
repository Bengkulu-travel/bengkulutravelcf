/**
 * app/api/rental/route.ts
 *
 * POST /api/rental
 * Simpan pesanan rental baru
 *
 * WA yang dikirim:
 *   1. Ke pemesan  → konfirmasi pesanan rental diterima
 *   2. Ke admin 1 & 2 → detail rental + instruksi konfirmasi
 */

import { notifyAdminNewOrder } from '@/lib/notify-admin';
import { transaksiTerkunci } from '@/lib/billing';
import { NextRequest, NextResponse } from 'next/server';
import { saveOrder, Order } from '@/lib/orders';
import { getCurrentUser } from '@/lib/supabase/server';
import { v4 as uuidv4 } from 'uuid';

// Label helper
const VEHICLE_MAP: Record<string, string> = {
  avanza: 'Toyota Avanza',
  innova: 'Toyota Innova',
  hiace:  'Toyota HiAce',
};
const RENTAL_TYPE_MAP: Record<string, string> = {
  with_driver: 'Dengan Sopir',
  lepas_kunci: 'Lepas Kunci',
};
const AREA_MAP: Record<string, string> = {
  dalam_kota: 'Dalam Kota',
  luar_kota:  'Luar Kota',
};

export async function POST(req: NextRequest) {
  const terkunci = await transaksiTerkunci();
  if (terkunci) return terkunci;

  try {
    const body = await req.json();
    const {
      name, phone, email,
      vehicle, rentalType, area,
      startDate, endDate, days,
      pickupTime, pickupAddress, notes,
      pricePerDay, driverFeePerDay, totalPrice,
      paymentMethod,
    } = body;

    if (!name || !phone || !vehicle || !totalPrice) {
      return NextResponse.json({ error: 'Data tidak lengkap' }, { status: 400 });
    }

    // ── Buat order ──
    const order = {
      id: 'RNT-' + uuidv4().split('-')[0].toUpperCase() + Date.now().toString().slice(-4),
      name,
      phone,
      email: email || '',
      route: `Rental ${VEHICLE_MAP[vehicle] || vehicle} (${RENTAL_TYPE_MAP[rentalType] || rentalType})`,
      routeId: 'rental',
      date: startDate,
      departureTime: `${startDate} s/d ${endDate} (${days} hari) · Ambil pukul ${pickupTime}`,
      passengers: 1,
      pickup: pickupAddress,
      dropoff: notes || '',
      harga: parseInt(pricePerDay) || 0,
      kodeUnik: 0,
      total: parseInt(totalPrice) || 0,
      status: 'pending' as const,
      paymentMethod: (paymentMethod === 'tunai' ? 'tunai' : 'qris') as 'qris' | 'tunai',
      createdAt: new Date().toISOString(),
    } as Order & { departureTime?: string };

    const user = await getCurrentUser().catch(() => null);
    await saveOrder({ ...(order as Order), ...(user ? { userId: user.id } : {}) });
    notifyAdminNewOrder('Rental', order);

    return NextResponse.json({ success: true, orderId: order.id });

  } catch (error) {
    console.error('Save rental order error:', error);
    return NextResponse.json({ error: 'Gagal menyimpan pesanan rental' }, { status: 500 });
  }
}

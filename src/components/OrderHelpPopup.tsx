'use client';
import { useEffect, useState } from 'react';

const KEY = 'bt-bantuan-pesanan';
const ADMIN_WA = '6282374497929';
const DELAY_MS = 4000;
const MAX_AGE_MS = 6 * 3_600_000;

export interface OrderHelp { orderId: string; message: string; hasEmail: boolean; at: number }

/** Dipanggil tepat sebelum pindah ke WhatsApp, agar popup tetap ada saat pelanggan kembali. */
export function rememberOrderHelp(data: Omit<OrderHelp, 'at'>) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ ...data, at: Date.now() })); } catch { /* abaikan */ }
  window.dispatchEvent(new Event(KEY));
}

const waUrl = (text: string) => `https://wa.me/${ADMIN_WA}?text=${encodeURIComponent(text)}`;

export default function OrderHelpPopup() {
  const [data, setData] = useState<OrderHelp | null>(null);
  const [showImage, setShowImage] = useState(true);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      clearTimeout(timer);
      try {
        const saved = JSON.parse(sessionStorage.getItem(KEY) || 'null') as OrderHelp | null;
        if (saved && Date.now() - saved.at < MAX_AGE_MS) {
          timer = setTimeout(() => setData(saved), Math.max(0, saved.at + DELAY_MS - Date.now()));
        }
      } catch { /* abaikan */ }
    };
    check();
    window.addEventListener(KEY, check);
    window.addEventListener('pageshow', check); // kembali dari WhatsApp
    return () => {
      clearTimeout(timer);
      window.removeEventListener(KEY, check);
      window.removeEventListener('pageshow', check);
    };
  }, []);

  if (!data) return null;

  const close = () => {
    try { sessionStorage.removeItem(KEY); } catch { /* abaikan */ }
    setData(null);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="bantuan-judul">
      <div className="w-full max-w-sm max-h-[85vh] overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        {showImage && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/salam.png" alt="Salam dari Travel Bengkulu" width={112} height={112}
            className="mx-auto mb-2 h-28 w-28 object-contain" onError={() => setShowImage(false)} />
        )}
        <h2 id="bantuan-judul" className="text-center text-lg font-bold text-slate-800">Terima kasih!</h2>
        <p className="mb-4 text-center text-xs text-slate-500">No. Pesanan: <strong>{data.orderId}</strong></p>

        <ol className="list-decimal space-y-3 pl-5 text-sm text-slate-700">
          <li>
            Pastikan pesanan sudah <strong>terkirim lewat WhatsApp</strong> ke admin. Jika belum, tekan tombol konfirmasi di bawah.
          </li>
          <li>
            {data.hasEmail
              ? <>Tiket dikirim ke email <strong>2 jam setelah jadwal keberangkatan</strong>. Jika belum masuk, cek folder spam, lalu minta admin mengirim ulang.</>
              : <>Anda tidak mengisi email, jadi tiket tidak dikirim otomatis. Hubungi admin jika memerlukan tiket.</>}
          </li>
          <li>Pembayaran tunai diserahkan langsung ke driver saat penjemputan.</li>
          <li>Simpan nomor pesanan ini sebagai bukti pemesanan.</li>
        </ol>

        <a href={waUrl(data.message)} className="mt-5 block rounded-xl bg-green-500 py-3 text-center text-sm font-bold text-white">
          Konfirmasi via WhatsApp
        </a>
        {data.hasEmail && (
          <a href={waUrl(`Halo Admin, mohon kirim ulang tiket saya ke email. No. Pesanan: ${data.orderId}`)}
            className="mt-2 block rounded-xl border border-slate-200 py-3 text-center text-sm font-semibold text-slate-700">
            Minta kirim ulang tiket
          </a>
        )}
        <button type="button" onClick={close} className="mt-2 w-full py-2 text-sm text-slate-500">Tutup</button>
      </div>
    </div>
  );
}

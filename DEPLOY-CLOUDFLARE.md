# Deploy Website 1 ke Cloudflare Workers (OpenNext)

Bukan Cloudflare Pages: adapter Pages lama (next-on-pages) hanya runtime edge. `proxy.ts` didukung
OpenNext secara **eksperimental** — uji redirect, /admin, dan /profil setelah tiap upgrade.

1. `npx wrangler login` lalu `npx wrangler r2 bucket create bengkulu-travel-cache`
2. Dashboard → Workers → Create → Import repository. Build command `npx opennextjs-cloudflare build`,
   deploy command `npx opennextjs-cloudflare deploy`.
3. **Build variables:** semua `NEXT_PUBLIC_*`, juga `SUPABASE_SERVICE_ROLE_KEY` bila halaman butuh saat build.
4. **Runtime secrets:** semua isi `.env.example` (termasuk `PDF_SERVICE_*`).
5. Uji di `*.workers.dev`: beranda, rute SEO, `/sitemap.xml`, `/?m=1`, login admin, cetak tiket,
   kirim invoice ke email sendiri, `/verify`, login Google (tambahkan URL staging di Supabase).
6. Cutover: tambah Custom Domain `bengkulutravel.com` dan `www`.
7. Cron: GitHub Actions `cron.yml` memanggil **bengkulutravel.com**. Nonaktifkan workflow di repo ini
   sampai cutover; sesudahnya isi secret `CRON_SECRET` dan matikan cron di repo/hosting lama.

Jangan pakai Redis produksi untuk staging bila cron aktif: tiket asli bisa ikut terkirim.

PDF rental (`confirm-rental`) dan kwitansi masih dirender di Website 1.

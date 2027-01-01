/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { BUILD_YEAR: String(new Date().getFullYear()) },
  poweredByHeader: false,
  compress: true,

  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 2592000,
    deviceSizes: [390, 640, 828, 1080, 1200],
    imageSizes: [16, 32, 64, 128, 256],
    remotePatterns: [],
  },

  experimental: {
    optimizePackageImports: ['lucide-react', '@headlessui/react'],
  },

  async headers() {
    return [
      // Data admin/developer tidak boleh tersimpan di CDN
      ...['/api/admin/:path*', '/api/developer/:path*'].map((source) => ({
        source,
        headers: [{ key: 'Cache-Control', value: 'private, no-store' }],
      })),
      {
        source: '/images/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ];
  },

  // ✅ Semua redirect digabung dalam SATU fungsi
  async redirects() {
    return [
      // www → tanpa www (dulu di netlify.toml)
      { source: '/:path*', has: [{ type: 'host', value: 'www.bengkulutravel.com' }], destination: 'https://bengkulutravel.com/:path*', permanent: true },

      // --- Fix 404 GSC ---
      {
        source: '/orang',
        destination: '/ongkos-travel-bengkulu-2026',
        permanent: true,
      },

      // --- Redirect dari blog lama ---
      { source: '/index.html', destination: '/', permanent: true },
      { source: '/p/bengkulutravelcom-layanan-travel-antar.html', destination: '/', permanent: true },
      { source: '/2026/02/travel-bengkulu-jambi.html', destination: '/travel-bengkulu-jambi', permanent: true },
      { source: '/2026/02/travel-bengkulu-ke-curup-door-to-door.html', destination: '/travel-bengkulu-curup', permanent: true },
      { source: '/2026/02/bengkulu-ke-jambi-berapa-jam.html', destination: '/jarak-jambi-bengkulu', permanent: true },
      { source: '/2026/02/travel-bengkulu-palembang-setiap-hari.html', destination: '/travel-bengkulu-palembang', permanent: true },
      { source: '/bengkulu-ke-palembang', destination: '/travel-bengkulu-palembang', permanent: true },
      // Fix 404 dari sitemap versi lama
      { source: '/bengkulu-palembang-berapa-jam', destination: '/bengkulu-ke-palembang-berapa-jam', permanent: true },
      { source: '/bengkulu-jambi-berapa-jam', destination: '/bengkulu-ke-jambi-berapa-jam', permanent: true },
      { source: '/2026/02/rental-mobil-curup.html', destination: '/rental-mobil-curup', permanent: true },
      { source: '/2026/02/kirim-paket-palembang-ke-bengkulu.html', destination: '/kirim-paket-bengkulu-palembang', permanent: true },
      { source: '/2026/02/kirim-paket-bengkulu-ke-palembang.html', destination: '/kirim-paket-bengkulu-palembang', permanent: true },
      { source: '/2026/02/transportasi-bengkulu-ke-padang.html', destination: '/travel-bengkulu-padang', permanent: true },
      { source: '/2026/02/travel-bengkulu-padang.html', destination: '/travel-bengkulu-padang', permanent: true },
      { source: '/2026/02/travel-palembang-ke-bengkulu-door-to-door-tanpa-transit.html', destination: '/travel-palembang-bengkulu', permanent: true },
      { source: '/2026/02/travel-bengkulu-ke-kota-jambi-door-to-door.html', destination: '/travel-bengkulu-jambi', permanent: true },
      // Label Blogger → halaman rute yang relevan (hindari soft-404 karena semua dilempar ke beranda)
      { source: '/search/label/Bengkulu Palembang', destination: '/travel-bengkulu-palembang', permanent: true },
      { source: '/search/label/Bengkulu%20Palembang', destination: '/travel-bengkulu-palembang', permanent: true },
      { source: '/search/label/:label*', destination: '/', permanent: true },
      { source: '/search/:path*', destination: '/', permanent: true },
      { source: '/p/:slug', destination: '/', permanent: true },
      { source: '/:year(\\d{4})/:month(\\d{2})/:slug', destination: '/', permanent: true },
    ];
  },
};

module.exports = nextConfig;

// Binding Cloudflare saat `next dev`
if (process.env.NODE_ENV === 'development') {
  require('@opennextjs/cloudflare').initOpenNextCloudflareForDev();
}

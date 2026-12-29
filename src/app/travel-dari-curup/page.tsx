import type { Metadata } from 'next';
import Link from 'next/link';
import ArticleLayout from '@/components/ArticleLayout';
import { SiloAnswer, SiloCta, SiloFaq, SiloJsonLd, SiloRelated } from '@/components/SiloBlocks';
import { getRouteById } from '@/lib/routes';
import { HUB, SITE, TUJUAN_CURUP } from '@/lib/curup-silo';

const title = 'Travel dari Curup – Muko Muko, Manna, Kaur & Pekanbaru';
const description = 'Jadwal, tarif, dan lama perjalanan travel dari Curup ke Muko Muko, Manna, Kaur, dan Pekanbaru. Pesan online di Travel Bengkulu.';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: SITE + HUB },
  openGraph: { title, description, url: SITE + HUB, images: ['/og-image.png'] },
};

const urut = [...TUJUAN_CURUP].sort((a, b) => a.lamaJam - b.lamaJam);
const faq: [string, string][] = [
  ['Tujuan mana yang paling cepat dari Curup?', `Curup–${urut[0].nama}, sekitar ${urut[0].lamaJam} jam.`],
  ['Rute mana yang paling lama?', `Curup–${urut[urut.length - 1].nama}, sekitar ${urut[urut.length - 1].lamaJam} jam.`],
  ['Apakah semua rute berangkat setiap hari?', 'Muko Muko, Manna, dan Kaur berangkat setiap hari. Pekanbaru berangkat sekali sehari pukul 14.00 WIB.'],
];

export default function Page() {
  return (
    <ArticleLayout
      title="Travel dari Curup"
      description="Pilih tujuan, cek jam berangkat dan tarifnya, lalu pesan kursi secara online."
      breadcrumbs={[{ label: 'Travel Bengkulu', href: '/travel-bengkulu' }, { label: 'Travel dari Curup' }]}
    >
      <SiloJsonLd
        faq={faq}
        crumbs={[
          { name: 'Home', href: SITE },
          { name: 'Travel Bengkulu', href: `${SITE}/travel-bengkulu` },
          { name: 'Travel dari Curup', href: SITE + HUB },
        ]}
      />
      <SiloAnswer>
        Dari Curup tersedia travel ke Muko Muko, Manna, Kaur, dan Pekanbaru dengan mobil random.
      </SiloAnswer>
      <h2>Jadwal dan Tarif</h2>
      <div className="overflow-x-auto">
        <table>
          <thead><tr><th>Tujuan</th><th>Jadwal</th><th>Lama</th><th>Tarif</th></tr></thead>
          <tbody>
            {TUJUAN_CURUP.map(t => (
              <tr key={t.slug}>
                <td><Link href={t.slug}>Curup–{t.nama}</Link></td>
                <td>{t.jadwal}</td>
                <td>± {t.lamaJam} jam</td>
                <td>Rp {getRouteById(t.routeId)!.price.toLocaleString('id-ID')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>Lama Perjalanan dari Curup</h2>
      <p>Urutan dari yang paling singkat:</p>
      <ol>
        {urut.map(t => (
          <li key={t.slug}><Link href={t.slug}>Curup–{t.nama}</Link>: sekitar {t.lamaJam} jam.</li>
        ))}
      </ol>
      <p>Waktu tempuh adalah perkiraan dan bisa berubah karena kondisi jalan atau cuaca.</p>
      {TUJUAN_CURUP.map(t => (
        <section key={t.slug}>
          <h2>Curup ke {t.nama}</h2>
          <p>{t.intro} <Link href={t.slug}>Lihat detail Curup–{t.nama}</Link>.</p>
        </section>
      ))}
      <SiloFaq title="Pertanyaan Seputar Travel dari Curup" faq={faq} />
      <SiloCta text="Sudah tahu tujuannya?" href="/pesan" />
      <SiloRelated
        links={[
          { href: '/travel-curup-bengkulu', label: 'Travel Curup–Bengkulu' },
          { href: '/travel-curup-padang', label: 'Travel Curup–Padang' },
          { href: '/travel-curup-bandung', label: 'Travel Curup–Bandung' },
          { href: '/hotel-di-curup', label: 'Hotel di Curup' },
          { href: '/makanan-khas-curup', label: 'Makanan Khas Curup' },
        ]}
      />
    </ArticleLayout>
  );
}

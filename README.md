# Dükkan (shop-app)

Next.js (App Router) ve Prisma (SQLite) ile yazılmış küçük bir e-ticaret uygulaması. Ürün listeleme, arama, sepet, sipariş ve şifreyle korunan bir yönetici paneli içerir. Ayrı bir backend yoktur; API'ler `app/api` altındaki route handler'lardır.

## Teknolojiler

- Next.js 15, React 19, TypeScript
- Prisma 6 + SQLite
- Vitest (testler), tsx (seed script'i)

## Kurulum

Gereksinim: Node.js 20+

```bash
npm install
cp .env.example .env      # ADMIN_PASSWORD ve SESSION_SECRET değerlerini doldurun
npm run db:push           # Prisma şemasını uygular; veri kaybı gerekirse uyarır
npm run seed              # Yalnızca yeni/test veritabanında: mevcut verileri siler
npm run dev               # http://localhost:3000
```

### Ortam değişkenleri

| Değişken         | Açıklama                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`   | SQLite bağlantısı, örn. `file:./dev.db`                                                           |
| `ADMIN_PASSWORD` | Yönetici şifresi. Tanımlı değilse yönetici girişi devre dışı kalır (`/api/admin/login` 503 döner). |
| `SESSION_SECRET`  | Müşteri sipariş erişim çerezlerini imzalamak için uzun, rastgele anahtar. Yoksa sipariş erişim oturumu oluşturulmaz. |

`.env` dosyası repoya eklenmez.

## Komutlar

| Komut               | Açıklama                                     |
| ------------------- | -------------------------------------------- |
| `npm run dev`       | Geliştirme sunucusu                          |
| `npm run build`     | Production derlemesi                         |
| `npm start`         | Derlenmiş uygulamayı çalıştırır              |
| `npm test`          | Vitest testleri                              |
| `npm run typecheck` | `tsc --noEmit`                               |
| `npm run db:push`   | Prisma şemasını veritabanına uygular         |
| `npm run seed`      | Örnek veriyi yükler (mevcut veriyi siler)    |
| `npm run setup`     | `db:push` + `seed` (mevcut veriyi siler)     |

## Klasör yapısı

```
app/          sayfalar ve API route'ları
  api/        REST endpoint'leri
  admin/      yönetici paneli ve giriş sayfası
components/   UI bileşenleri
lib/          db, fiyatlandırma, config, sepet, sipariş, oturum
utils/        küçük yardımcılar (para, sepet cookie'si, sipariş)
helpers/      sepet ve tarih yardımcıları
prisma/       şema ve seed
tests/        Vitest testleri
middleware.ts yönetici alanı koruması
```

## Mimari notlar

### Fiyatlandırma

Sepet, checkout ve sipariş tutarları yalnızca `lib/pricing.ts` içindeki `calculateTotal()` / `calculateBreakdown()` ile hesaplanır. Toplamı başka bir yerde hesaplamayın. Oranlar `lib/config.ts` içinde tanımlıdır.

- KDV: %20 (`TAX_RATE`)
- Hacim indirimi: ara toplam 1000 TL'nin **üzerindeyse** %10 (`DISCOUNT_THRESHOLD`, `DISCOUNT_RATE`). Tam 1000 TL indirim almaz.
- Uygulama sırası: hacim indirimi → kupon → KDV (indirimli tutar üzerinden)
- Tutarlar `round2()` ile kuruşa yuvarlanır.

Kupon kodu sepet sayfasından uygulanır ve sipariş sırasında yeniden doğrulanır (`lib/coupons.ts`). Kod ve kupon indirimi siparişe kaydedilir; kupon detayda gösterilir. `Coupon` örnekleri için yalnızca yeni/test veritabanında `npm run seed` çalıştırın.

### Sepet

Sepet sunucu tarafında `cart` adlı bir cookie'de JSON olarak tutulur (7 gün geçerli). Uygulanan kupon ayrı bir cookie'de tutulur. İlgili kod: `lib/cart.ts`, `utils/cart_cookie.ts`.

### Sipariş akışı

```
/cart → /checkout → POST /api/orders → sipariş oluşur, stok düşer
```

- `POST /api/checkout` yalnızca tutarı hesaplar (`subtotal`, `discount`, `tax`, `total`) ve hiçbir şey kaydetmez.
- `POST /api/orders` girdiyi doğrular, ardından tek bir transaction içinde stoğu kontrol edip düşer, müşteriyi upsert eder ve siparişi kaydeder (`lib/orders.ts`). Böylece eşzamanlı siparişlerde stok eksiye düşmez.
- Hatalar `{ error, field? }` biçiminde döner: doğrulama hatasında 400, yetersiz stokta 409, beklenmeyen hatada 500.
- Başarılı siparişten sonra sepet/kupon temizlenir ve `customerId` adlı, HMAC imzalı, `httpOnly` sipariş erişim cookie'si ayarlanır. Cookie yalnızca o tarayıcıda oluşturulmuş siparişlerin ID'lerini taşır (en fazla 50); `GET /api/orders`, sipariş detayı ve iptal uçları hem müşteri hem sipariş ID iznini kontrol eder. Başkasının e-postasıyla yeni sipariş vermek geçmiş siparişlere erişim sağlamaz. Eski müşteri-ID çerezleri geçersizdir; e-posta doğrulama altyapısı olmadan eski siparişlere yeniden erişim sağlanamaz.
- Yalnızca `PENDING` sipariş iptal edilir; stok iadesi aynı transaction içinde yapılır ve çift iptalde tekrar artırılmaz.

### Yönetici alanı

`/admin` sayfası ve `/api/admin/*` endpoint'leri `middleware.ts` ile korunur. Girişte HMAC-SHA256 ile imzalanmış, `httpOnly` bir `admin_session` cookie'si verilir (8 saat geçerli). Giriş yapılmadan gelen sayfa istekleri `/admin/login`'e yönlendirilir, API istekleri ise 401 alır. Panel 5 adet ve altındaki stokları uyarı bandında gösterir.

## API

| Metot                       | Yol                       | Açıklama                                 |
| --------------------------- | ------------------------- | ---------------------------------------- |
| GET                         | `/api/products`           | Tüm ürünler                              |
| GET                         | `/api/products/:id`       | Tek ürün                                 |
| GET                         | `/api/search?q=&category=` | Ürün adı/açıklaması ve kategori filtresi |
| GET                         | `/api/categories`          | Tekrarsız, alfabetik kategori listesi   |
| GET / POST / PATCH / DELETE | `/api/cart`               | Sepeti okur, ürün ekler, miktar günceller, ürün siler |
| POST / DELETE               | `/api/cart/coupon`        | Kupon uygular veya kaldırır              |
| POST                        | `/api/checkout`           | Tutar hesaplar                           |
| GET / POST                  | `/api/orders`             | Siparişleri listeler, yeni sipariş oluşturur |
| POST                        | `/api/orders/:id/cancel`  | Yetkili, hazırlanan siparişi iptal eder ve stoğu iade eder |
| POST / DELETE               | `/api/admin/login`        | Yönetici girişi ve çıkışı                |
| GET / POST / PUT            | `/api/admin/products`     | Ürünleri listeler, ekler, günceller (korumalı) |
| POST                        | `/api/admin/stock`        | Stok miktarını ayarlar (korumalı)        |

## Veri modeli

`Product`, `Customer`, `Order`, `OrderItem`, `Coupon` (bkz. `prisma/schema.prisma`). Sipariş durumları: `PENDING`, `SHIPPED`, `CANCELLED`.

Seed script'i 10 ürün, bir demo müşteri (`demo@example.com`) ve örnek kuponlar yükler. Çalıştırmadan önce mevcut tüm veriyi siler.

## Testler

```bash
npm test
```

Veritabanı kullanan testler, `tests/helpers/testDb.ts` aracılığıyla her test dosyası için ayrı bir SQLite dosyası (`test-*.db`) oluşturur. PR açmadan önce testlerin ve `npm run typecheck` komutunun temiz geçtiğinden emin olun.

## Bilinen sınırlamalar

- Sipariş sonrası müşteriye e-posta gönderimi yok. E-posta sahipliği doğrulanamadığı için eski siparişlere erişim yenilenemiyor; bunun için doğrulamalı bir giriş akışı gerekir.
- `npm run setup` ve `npm run seed` mevcut sipariş/ürünleri siler. Mevcut veritabanında şema güncellemesi için yalnızca `npm run db:push` kullanın.

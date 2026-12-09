# Gym For We — Spor Ağırlık Takip PWA'si

Küçük bir arkadaş grubunun antrenman kayıtlarını (ağırlık/set/tekrar), vücut
ölçümlerini ve ilerlemesini tuttuğu, kendi barındırdığım (self-hosted) bir
web uygulaması. Üretimde gerçek kullanıcılarla çalışıyor.

## Özellikler

- JWT ile kimlik doğrulama, bcrypt ile şifre hash'leme
- Admin paneli: kullanıcı ekle/sil/şifre değiştir, rol yönetimi
- Antrenman kaydı ekle/güncelle/sil, egzersiz kütüphanesi
- Vücut ölçümü takibi, haftalık istatistikler
- Kullanıcılar arası paylaşım/istek sistemi (`/api/share/*`)
- PWA: service worker ile çevrimdışı kullanım, ana ekrana eklenebilir
- Token süresi dolunca otomatik oturum kapatma

## Stack

- **Backend:** Node.js, Express 5, `better-sqlite3`, JWT, bcrypt
- **Frontend:** Vanilla HTML/CSS/JS (framework yok), GSAP ile animasyon
- **Deploy:** Docker Compose, production'da nginx reverse proxy arkasında

## Çalıştırma

```bash
cd backend
cp .env.example .env   # JWT_SECRET'i openssl rand -hex 32 ile üret
npm install
node server.js          # http://localhost:3000
```

Frontend statik dosyalardır; `frontend/index.html` tarayıcıda açılabilir veya
`compose.yaml` ile tüm sistem Docker üzerinde ayağa kaldırılabilir.

## Not

Egzersiz videoları [openGym](https://github.com/DuarteSantos8/openGym)
projesinden (AGPL-3.0) alınmıştır ve lisans nedeniyle bu repoya dahil
edilmemiştir; kaynak linkleri `opengym-exercise-links.md` dosyasındadır.

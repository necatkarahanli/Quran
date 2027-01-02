# Quranim — Google Play ve Üzerine Güncelleme Rehberi

Bu rehber, **Quranim** (`com.kuranim.app`) uygulamasını Google Play'e hazır hale getirmeniz ve her yeni sürümü **eski sürümü silmeden doğrudan üzerine güncelleme** olarak yüklemeniz için gereken tek seferlik kurulumu anlatır.

## 1. Tek Seferlik İmza Anahtarı (Keystore) Oluşturma

Android'de yeni sürümün eski sürümün **üzerine kurulabilmesi** (ve Google Play'e yüklenebilmesi) için tüm sürümlerin **aynı imza anahtarıyla** imzalanması zorunludur.

Bilgisayarınızda aşağıdaki komutu **bir kez** çalıştırın (Java kurulu olmalıdır):

```bash
keytool -genkeypair -v -storetype PKCS12 \
  -keystore upload-keystore.jks \
  -alias quranim \
  -keyalg RSA -keysize 2048 -validity 10000
```

Bu işlemin ardından oluşan `upload-keystore.jks` dosyasını ve belirlediğiniz şifreyi **mutlaka güvenli bir yerde yedekleyin**. Bu anahtarı kaybederseniz mevcut uygulamanın üzerine güncelleme gönderemezsiniz.

Ardından dosyayı tek satır Base64 metnine çevirin:

- **macOS / Linux:**
  ```bash
  base64 -w 0 upload-keystore.jks > keystore.b64.txt
  ```
  (macOS'ta `-w 0` yerine: `base64 -i upload-keystore.jks | tr -d '\n' > keystore.b64.txt`)
- **Windows (PowerShell):**
  ```powershell
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("upload-keystore.jks")) | Set-Content keystore.b64.txt
  ```

## 2. GitHub Secrets Ayarları (Tek Seferlik)

GitHub deponuzda **Settings → Secrets and variables → Actions → New repository secret** yolunu izleyip aşağıdaki **4 gizli değeri** ekleyin:

| Secret Adı | Değer |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | `keystore.b64.txt` dosyasının içindeki metnin tamamı |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore oluştururken belirlediğiniz şifre |
| `ANDROID_KEY_ALIAS` | `quranim` (farklı yazdıysanız o takma ad) |
| `ANDROID_KEY_PASSWORD` | Anahtar şifresi (PKCS12 için genellikle keystore şifresiyle aynıdır) |

> `upload-keystore.jks` ve `keystore.b64.txt` dosyalarını **asla GitHub'a yüklemeyin**; yalnızca GitHub Secrets içinde saklayın.

## 3. Her Güncellemede Otomatik Sürüm Artışı ve Çıktılar

Kodunuzu `main` veya `master` dalına her gönderdiğinizde (veya **Actions → Build Android → Run workflow** ile manuel başlattığınızda) şu iki dosya otomatik olarak **daha yüksek bir `versionCode`** ve **aynı kalıcı imza** ile üretilir:

1. **`Quranim-PlayStore-AAB-v...`** (`app-release.aab`): Doğrudan **Google Play Console**'a yüklenir.
2. **`Quranim-Release-APK-v...`** (`app-release.apk`): Telefonunuza doğrudan kurulabilir; her yeni APK eski sürümü silmeden **güncelleme olarak üzerine yüklenir** ve yer imleri/ayarlar/indirilen sesler korunur.

> **İlk geçiş notu:** Telefonunuzda daha önce derlenen eski *debug* APK yüklüyse, imzalar farklı olduğu için **sadece bir kez** eski debug sürümü kaldırıp yeni `Quranim-Release-APK` sürümünü kurun. Ondan sonraki **tüm güncellemeler** silmeden doğrudan üzerine kurulur.

## 4. Google Play Console Kontrol Listesi

- **Paket adı:** `com.kuranim.app` (sabit kalmalıdır, değiştirmeyin)
- **Hedef API seviyesi:** `API 35` (iş akışı tarafından otomatik ayarlanır)
- **Gizlilik Politikası URL'si:** Uygulamayla gelen `/privacy.html` sayfasını yayınladığınız adresten (ör. GitHub Pages) ekleyin
- **Mikrofon izni (`RECORD_AUDIO`):** Canlı tilavet ve ezber takip özelliği için kullanıldığını, sesin sunucuda saklanmadığını belirtin
- **Uygulama İmzası (Play App Signing):** Google Play Console'da **Play App Signing**'i etkin bırakın ve yükleme anahtarı olarak ürettiğiniz `.aab` dosyasını gönderin

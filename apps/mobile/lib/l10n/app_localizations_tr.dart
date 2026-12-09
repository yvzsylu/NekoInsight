// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Turkish (`tr`).
class AppLocalizationsTr extends AppLocalizations {
  AppLocalizationsTr([String locale = 'tr']) : super(locale);

  @override
  String get appTitle => 'NekoInsight';

  @override
  String get loginTitle => 'Giriş yap';

  @override
  String get loginSubtitle => 'Verine sor, raporunu al.';

  @override
  String get email => 'E-posta';

  @override
  String get password => 'Şifre';

  @override
  String get signIn => 'Giriş yap';

  @override
  String get passwordTab => 'Şifre';

  @override
  String get codeTab => 'E-posta kodu';

  @override
  String get sendCode => 'Kod gönder';

  @override
  String codeSent(String email) {
    return '$email adresine 6 haneli bir kod gönderdik.';
  }

  @override
  String get code => 'Doğrulama kodu';

  @override
  String get verifyCode => 'Doğrula';

  @override
  String get demoHint =>
      'Demo kullanıcıları: analyst@demo.local, viewer@demo.local';

  @override
  String get invalidEmail => 'Geçerli bir e-posta girin.';

  @override
  String get requiredField => 'Bu alan gerekli.';

  @override
  String get invalidCode => '6 haneli kodu girin.';

  @override
  String get errorInvalidCredentials => 'E-posta veya şifre hatalı.';

  @override
  String get errorInvalidCode => 'Kod hatalı ya da süresi dolmuş.';

  @override
  String get errorRateLimited =>
      'Çok fazla deneme yapıldı. Biraz sonra tekrar deneyin.';

  @override
  String get errorDailyCap =>
      'Bu projenin bugünkü yapay zekâ kullanım hakkı doldu. Kayıtlı raporları açıp yeniden çalıştırabilirsiniz; yeni sorular yarın tekrar açılır.';

  @override
  String get errorNetwork => 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.';

  @override
  String get errorInactive => 'Hesabınız devre dışı. Yöneticinizle görüşün.';

  @override
  String get errorGeneric => 'Bir şeyler ters gitti. Tekrar deneyin.';

  @override
  String get retry => 'Tekrar dene';

  @override
  String get loading => 'Yükleniyor…';

  @override
  String get projectsTitle => 'Proje seçin';

  @override
  String get noProjects => 'Henüz bir projeye eklenmediniz.';

  @override
  String get noProjectsHint => 'Proje yöneticinizden erişim isteyin.';

  @override
  String get roleViewer => 'İzleyici';

  @override
  String get roleAnalyst => 'Analist';

  @override
  String get roleProjectAdmin => 'Proje yöneticisi';

  @override
  String get switchProject => 'Projeyi değiştir';

  @override
  String get signOut => 'Çıkış yap';

  @override
  String get tabAsk => 'Sor';

  @override
  String get tabReports => 'Raporlar';

  @override
  String get configErrorTitle => 'Uygulama yapılandırılmamış';

  @override
  String get configErrorBody =>
      'SUPABASE_URL ve SUPABASE_PUBLISHABLE_KEY değerleri --dart-define-from-file ile verilmeli.';

  @override
  String get askTitle => 'Ne öğrenmek istersiniz?';

  @override
  String get askPlaceholder => 'Örn. Geçen ay bölgelere göre ciro nasıldı?';

  @override
  String get askSubmit => 'Raporu hazırla';

  @override
  String get askViewerOnly => 'Soru sormak için analist rolü gerekir.';

  @override
  String get askViewerHint =>
      'Raporlar sekmesinden paylaşılan raporları görebilirsiniz.';

  @override
  String get voiceStart => 'Sesle sor';

  @override
  String get voiceStop => 'Dinlemeyi durdur';

  @override
  String get listening => 'Dinliyorum…';

  @override
  String get voiceError =>
      'Ses tanıma başlatılamadı. Mikrofon ve konuşma tanıma izinlerini kontrol edin.';

  @override
  String get starterTitle => 'Bu projede sorabilecekleriniz';

  @override
  String get starterEmpty =>
      'Veri profillendikten sonra burada örnek sorular görünecek.';

  @override
  String get newQuestion => 'Yeni soru';

  @override
  String get openReport => 'Raporu aç';

  @override
  String get answerClarification => 'Netleştirmeyi yanıtla';

  @override
  String get stepsTitle => 'Rapor hazırlanıyor';

  @override
  String get stepsTitleDone => 'Rapor hazır';

  @override
  String get stepsTitleFailed => 'Rapor tamamlanamadı';

  @override
  String get stepsTitleClarify => 'Netleştirme gerekiyor';

  @override
  String stepsProgress(int done, int total) {
    return '$done/$total adım';
  }

  @override
  String get stepUnderstand => 'Soru anlaşılıyor';

  @override
  String get stepPlan => 'Rapor planlanıyor';

  @override
  String get stepGuard => 'Sorgular güvenlik kontrolünden geçiyor';

  @override
  String get stepExecute => 'Sorgular çalıştırılıyor';

  @override
  String get stepRepair => 'Hatalı sorgular düzeltiliyor';

  @override
  String get stepNarrate => 'Analiz yazılıyor';

  @override
  String get stepSave => 'Kaydediliyor';

  @override
  String get stepPending => 'Bekliyor';

  @override
  String get stepSkipped => 'Atlandı';

  @override
  String get stepFailed => 'Başarısız';

  @override
  String get errorBadRequest =>
      'İstek geçersiz. Projede onaylı veri olduğundan emin olun.';

  @override
  String get errorUnauthorized =>
      'Oturumunuzun süresi doldu. Lütfen yeniden giriş yapın.';

  @override
  String get errorForbidden => 'Bu işlem için yetkiniz yok.';

  @override
  String get errorNotFound => 'Kayıt bulunamadı.';

  @override
  String get errorConflict =>
      'Bu kayıt az önce değişti. Yenileyip tekrar deneyin.';

  @override
  String get errorUpstream =>
      'Yapay zekâ servisi şu an yoğun. Biraz sonra tekrar deneyin.';

  @override
  String get errorTooLarge => 'İstek çok büyük.';

  @override
  String get reportTitle => 'Rapor';

  @override
  String get reportNotFound => 'Rapor bulunamadı ya da görme yetkiniz yok.';

  @override
  String get reportLoadError => 'Rapor yüklenemedi.';

  @override
  String versionLabel(int version) {
    return 'v$version';
  }

  @override
  String viewingOldVersion(int version, int current) {
    return 'v$version görüntüleniyor (güncel: v$current)';
  }

  @override
  String get backToCurrent => 'Güncel sürüm';

  @override
  String get revertToThis => 'Bu sürüme dön';

  @override
  String revertTitle(int version) {
    return 'v$version sürümüne dönülsün mü?';
  }

  @override
  String get revertBody =>
      'Raporun yeni bir sürümü oluşturulur; eski sürümler silinmez.';

  @override
  String get confirm => 'Onayla';

  @override
  String get cancel => 'Vazgeç';

  @override
  String get versionsTitle => 'Sürümler';

  @override
  String get versionCurrent => 'Güncel';

  @override
  String versionBy(String name, String date) {
    return '$name · $date';
  }

  @override
  String get assumptionsTitle => 'Varsayımlar';

  @override
  String get notRight => 'Doğru değil';

  @override
  String notRightPrefix(String assumption) {
    return 'Şu varsayım doğru değil: \"$assumption\". ';
  }

  @override
  String get analysisTitle => 'Analiz';

  @override
  String get narrativeMissing => 'Bu sürüm için analiz yok.';

  @override
  String get suggestionsTitle => 'Devam etmek için';

  @override
  String get refineHint => 'Raporu değiştirin: örn. sadece Marmara\'yı göster';

  @override
  String get refineSend => 'Uygula';

  @override
  String get blockRefine => 'Bu bölümü değiştir';

  @override
  String blockRefineTitle(String title) {
    return '$title — değişiklik';
  }

  @override
  String get blockRefineHint => 'Örn. pasta grafiğe çevir, ilk 10 ile sınırla';

  @override
  String get aiDetails => 'Yapay zekâ ne yaptı?';

  @override
  String aiDetailsRun(String duration, String rows, String tokens) {
    return 'Süre $duration · $rows satır okundu · $tokens token';
  }

  @override
  String aiDetailsBlock(String rows, String duration) {
    return '$rows satır · $duration';
  }

  @override
  String get repairsTitle => 'Düzeltilen sorgular';

  @override
  String get copySql => 'SQL\'i kopyala';

  @override
  String get copied => 'Kopyalandı';

  @override
  String get blockError => 'Bu bölüm çalıştırılamadı.';

  @override
  String get blockEmpty => 'Bu bölüm için veri yok.';

  @override
  String get blockLoading => 'Hazırlanıyor…';

  @override
  String tableTruncated(int shown, String total) {
    return 'İlk $shown satır gösteriliyor ($total satır).';
  }

  @override
  String kpiChange(String change) {
    return '$change önceki döneme göre';
  }

  @override
  String get clarifyAnswerHint => 'Ya da kendi yanıtınızı yazın';

  @override
  String get clarifySend => 'Yanıtla';

  @override
  String get clarifyViewerOnly =>
      'Yapay zekâ netleştirme bekliyor; rapor sahibi yanıtlayabilir.';

  @override
  String get runFailed => 'Rapor çalıştırılamadı.';

  @override
  String get voiceRefine => 'Sesle değiştir';

  @override
  String get librarySearch => 'Rapor veya kişi ara';

  @override
  String get filterAll => 'Tümü';

  @override
  String get filterSaved => 'Kaydedilenler';

  @override
  String get filterMine => 'Benim';

  @override
  String get libraryTab => 'Raporlar';

  @override
  String get historyTab => 'Geçmişim';

  @override
  String get libraryEmpty => 'Henüz rapor yok.';

  @override
  String get libraryEmptyAnalyst => 'İlk sorunuzu Sor sekmesinden sorun.';

  @override
  String get libraryEmptyViewer =>
      'Paylaşılan (kaydedilen) raporlar burada görünür.';

  @override
  String get libraryNoMatch => 'Aramanızla eşleşen rapor yok.';

  @override
  String get historyEmpty => 'Henüz bir rapor çalıştırmadınız.';

  @override
  String get savedBadge => 'Kaydedildi';

  @override
  String ownerAndTime(String owner, String time) {
    return '$owner · $time';
  }

  @override
  String get runSucceeded => 'Başarılı';

  @override
  String get runFailedShort => 'Başarısız';

  @override
  String get runRunning => 'Çalışıyor';

  @override
  String get runClarify => 'Netleştirme bekliyor';

  @override
  String get runScheduled => 'Zamanlanmış';

  @override
  String get neverRun => 'Henüz çalıştırılmadı';

  @override
  String get rerun => 'Yeniden çalıştır';

  @override
  String get rerunning => 'Yeniden çalıştırılıyor…';

  @override
  String get rerunDone => 'Rapor güncel verilerle yeniden çalıştırıldı.';

  @override
  String get sharePdf => 'PDF olarak paylaş';

  @override
  String get pdfPreparing => 'PDF hazırlanıyor…';

  @override
  String get pdfError => 'PDF oluşturulamadı.';

  @override
  String get moreActions => 'Diğer işlemler';
}

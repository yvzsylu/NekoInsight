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
  String get reportsComingSoon =>
      'Rapor kütüphanesi bir sonraki adımda geliyor.';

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
  String durationSeconds(String seconds) {
    return '$seconds sn';
  }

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
}

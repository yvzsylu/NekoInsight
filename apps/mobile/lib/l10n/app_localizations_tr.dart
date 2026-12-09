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
  String get askComingSoon => 'Soru sorma ekranı bir sonraki adımda geliyor.';

  @override
  String get reportsComingSoon =>
      'Rapor kütüphanesi bir sonraki adımda geliyor.';

  @override
  String get configErrorTitle => 'Uygulama yapılandırılmamış';

  @override
  String get configErrorBody =>
      'SUPABASE_URL ve SUPABASE_PUBLISHABLE_KEY değerleri --dart-define-from-file ile verilmeli.';
}

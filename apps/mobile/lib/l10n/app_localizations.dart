import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_tr.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'l10n/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[Locale('tr')];

  /// No description provided for @appTitle.
  ///
  /// In tr, this message translates to:
  /// **'NekoInsight'**
  String get appTitle;

  /// No description provided for @loginTitle.
  ///
  /// In tr, this message translates to:
  /// **'Giriş yap'**
  String get loginTitle;

  /// No description provided for @loginSubtitle.
  ///
  /// In tr, this message translates to:
  /// **'Verine sor, raporunu al.'**
  String get loginSubtitle;

  /// No description provided for @email.
  ///
  /// In tr, this message translates to:
  /// **'E-posta'**
  String get email;

  /// No description provided for @password.
  ///
  /// In tr, this message translates to:
  /// **'Şifre'**
  String get password;

  /// No description provided for @signIn.
  ///
  /// In tr, this message translates to:
  /// **'Giriş yap'**
  String get signIn;

  /// No description provided for @passwordTab.
  ///
  /// In tr, this message translates to:
  /// **'Şifre'**
  String get passwordTab;

  /// No description provided for @codeTab.
  ///
  /// In tr, this message translates to:
  /// **'E-posta kodu'**
  String get codeTab;

  /// No description provided for @sendCode.
  ///
  /// In tr, this message translates to:
  /// **'Kod gönder'**
  String get sendCode;

  /// No description provided for @codeSent.
  ///
  /// In tr, this message translates to:
  /// **'{email} adresine 6 haneli bir kod gönderdik.'**
  String codeSent(String email);

  /// No description provided for @code.
  ///
  /// In tr, this message translates to:
  /// **'Doğrulama kodu'**
  String get code;

  /// No description provided for @verifyCode.
  ///
  /// In tr, this message translates to:
  /// **'Doğrula'**
  String get verifyCode;

  /// No description provided for @demoHint.
  ///
  /// In tr, this message translates to:
  /// **'Demo kullanıcıları: analyst@demo.local, viewer@demo.local'**
  String get demoHint;

  /// No description provided for @invalidEmail.
  ///
  /// In tr, this message translates to:
  /// **'Geçerli bir e-posta girin.'**
  String get invalidEmail;

  /// No description provided for @requiredField.
  ///
  /// In tr, this message translates to:
  /// **'Bu alan gerekli.'**
  String get requiredField;

  /// No description provided for @invalidCode.
  ///
  /// In tr, this message translates to:
  /// **'6 haneli kodu girin.'**
  String get invalidCode;

  /// No description provided for @errorInvalidCredentials.
  ///
  /// In tr, this message translates to:
  /// **'E-posta veya şifre hatalı.'**
  String get errorInvalidCredentials;

  /// No description provided for @errorInvalidCode.
  ///
  /// In tr, this message translates to:
  /// **'Kod hatalı ya da süresi dolmuş.'**
  String get errorInvalidCode;

  /// No description provided for @errorRateLimited.
  ///
  /// In tr, this message translates to:
  /// **'Çok fazla deneme yapıldı. Biraz sonra tekrar deneyin.'**
  String get errorRateLimited;

  /// No description provided for @errorNetwork.
  ///
  /// In tr, this message translates to:
  /// **'Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.'**
  String get errorNetwork;

  /// No description provided for @errorInactive.
  ///
  /// In tr, this message translates to:
  /// **'Hesabınız devre dışı. Yöneticinizle görüşün.'**
  String get errorInactive;

  /// No description provided for @errorGeneric.
  ///
  /// In tr, this message translates to:
  /// **'Bir şeyler ters gitti. Tekrar deneyin.'**
  String get errorGeneric;

  /// No description provided for @retry.
  ///
  /// In tr, this message translates to:
  /// **'Tekrar dene'**
  String get retry;

  /// No description provided for @loading.
  ///
  /// In tr, this message translates to:
  /// **'Yükleniyor…'**
  String get loading;

  /// No description provided for @projectsTitle.
  ///
  /// In tr, this message translates to:
  /// **'Proje seçin'**
  String get projectsTitle;

  /// No description provided for @noProjects.
  ///
  /// In tr, this message translates to:
  /// **'Henüz bir projeye eklenmediniz.'**
  String get noProjects;

  /// No description provided for @noProjectsHint.
  ///
  /// In tr, this message translates to:
  /// **'Proje yöneticinizden erişim isteyin.'**
  String get noProjectsHint;

  /// No description provided for @roleViewer.
  ///
  /// In tr, this message translates to:
  /// **'İzleyici'**
  String get roleViewer;

  /// No description provided for @roleAnalyst.
  ///
  /// In tr, this message translates to:
  /// **'Analist'**
  String get roleAnalyst;

  /// No description provided for @roleProjectAdmin.
  ///
  /// In tr, this message translates to:
  /// **'Proje yöneticisi'**
  String get roleProjectAdmin;

  /// No description provided for @switchProject.
  ///
  /// In tr, this message translates to:
  /// **'Projeyi değiştir'**
  String get switchProject;

  /// No description provided for @signOut.
  ///
  /// In tr, this message translates to:
  /// **'Çıkış yap'**
  String get signOut;

  /// No description provided for @tabAsk.
  ///
  /// In tr, this message translates to:
  /// **'Sor'**
  String get tabAsk;

  /// No description provided for @tabReports.
  ///
  /// In tr, this message translates to:
  /// **'Raporlar'**
  String get tabReports;

  /// No description provided for @askComingSoon.
  ///
  /// In tr, this message translates to:
  /// **'Soru sorma ekranı bir sonraki adımda geliyor.'**
  String get askComingSoon;

  /// No description provided for @reportsComingSoon.
  ///
  /// In tr, this message translates to:
  /// **'Rapor kütüphanesi bir sonraki adımda geliyor.'**
  String get reportsComingSoon;

  /// No description provided for @configErrorTitle.
  ///
  /// In tr, this message translates to:
  /// **'Uygulama yapılandırılmamış'**
  String get configErrorTitle;

  /// No description provided for @configErrorBody.
  ///
  /// In tr, this message translates to:
  /// **'SUPABASE_URL ve SUPABASE_PUBLISHABLE_KEY değerleri --dart-define-from-file ile verilmeli.'**
  String get configErrorBody;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['tr'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'tr':
      return AppLocalizationsTr();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}

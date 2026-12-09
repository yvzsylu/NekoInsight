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

  /// No description provided for @errorDailyCap.
  ///
  /// In tr, this message translates to:
  /// **'Bu projenin bugünkü yapay zekâ kullanım hakkı doldu. Kayıtlı raporları açıp yeniden çalıştırabilirsiniz; yeni sorular yarın tekrar açılır.'**
  String get errorDailyCap;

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

  /// No description provided for @askTitle.
  ///
  /// In tr, this message translates to:
  /// **'Ne öğrenmek istersiniz?'**
  String get askTitle;

  /// No description provided for @askPlaceholder.
  ///
  /// In tr, this message translates to:
  /// **'Örn. Geçen ay bölgelere göre ciro nasıldı?'**
  String get askPlaceholder;

  /// No description provided for @askSubmit.
  ///
  /// In tr, this message translates to:
  /// **'Raporu hazırla'**
  String get askSubmit;

  /// No description provided for @askViewerOnly.
  ///
  /// In tr, this message translates to:
  /// **'Soru sormak için analist rolü gerekir.'**
  String get askViewerOnly;

  /// No description provided for @askViewerHint.
  ///
  /// In tr, this message translates to:
  /// **'Raporlar sekmesinden paylaşılan raporları görebilirsiniz.'**
  String get askViewerHint;

  /// No description provided for @voiceStart.
  ///
  /// In tr, this message translates to:
  /// **'Sesle sor'**
  String get voiceStart;

  /// No description provided for @voiceStop.
  ///
  /// In tr, this message translates to:
  /// **'Dinlemeyi durdur'**
  String get voiceStop;

  /// No description provided for @listening.
  ///
  /// In tr, this message translates to:
  /// **'Dinliyorum…'**
  String get listening;

  /// No description provided for @voiceError.
  ///
  /// In tr, this message translates to:
  /// **'Ses tanıma başlatılamadı. Mikrofon ve konuşma tanıma izinlerini kontrol edin.'**
  String get voiceError;

  /// No description provided for @starterTitle.
  ///
  /// In tr, this message translates to:
  /// **'Bu projede sorabilecekleriniz'**
  String get starterTitle;

  /// No description provided for @starterEmpty.
  ///
  /// In tr, this message translates to:
  /// **'Veri profillendikten sonra burada örnek sorular görünecek.'**
  String get starterEmpty;

  /// No description provided for @newQuestion.
  ///
  /// In tr, this message translates to:
  /// **'Yeni soru'**
  String get newQuestion;

  /// No description provided for @openReport.
  ///
  /// In tr, this message translates to:
  /// **'Raporu aç'**
  String get openReport;

  /// No description provided for @answerClarification.
  ///
  /// In tr, this message translates to:
  /// **'Netleştirmeyi yanıtla'**
  String get answerClarification;

  /// No description provided for @stepsTitle.
  ///
  /// In tr, this message translates to:
  /// **'Rapor hazırlanıyor'**
  String get stepsTitle;

  /// No description provided for @stepsTitleDone.
  ///
  /// In tr, this message translates to:
  /// **'Rapor hazır'**
  String get stepsTitleDone;

  /// No description provided for @stepsTitleFailed.
  ///
  /// In tr, this message translates to:
  /// **'Rapor tamamlanamadı'**
  String get stepsTitleFailed;

  /// No description provided for @stepsTitleClarify.
  ///
  /// In tr, this message translates to:
  /// **'Netleştirme gerekiyor'**
  String get stepsTitleClarify;

  /// No description provided for @stepsProgress.
  ///
  /// In tr, this message translates to:
  /// **'{done}/{total} adım'**
  String stepsProgress(int done, int total);

  /// No description provided for @stepUnderstand.
  ///
  /// In tr, this message translates to:
  /// **'Soru anlaşılıyor'**
  String get stepUnderstand;

  /// No description provided for @stepPlan.
  ///
  /// In tr, this message translates to:
  /// **'Rapor planlanıyor'**
  String get stepPlan;

  /// No description provided for @stepGuard.
  ///
  /// In tr, this message translates to:
  /// **'Sorgular güvenlik kontrolünden geçiyor'**
  String get stepGuard;

  /// No description provided for @stepExecute.
  ///
  /// In tr, this message translates to:
  /// **'Sorgular çalıştırılıyor'**
  String get stepExecute;

  /// No description provided for @stepRepair.
  ///
  /// In tr, this message translates to:
  /// **'Hatalı sorgular düzeltiliyor'**
  String get stepRepair;

  /// No description provided for @stepNarrate.
  ///
  /// In tr, this message translates to:
  /// **'Analiz yazılıyor'**
  String get stepNarrate;

  /// No description provided for @stepSave.
  ///
  /// In tr, this message translates to:
  /// **'Kaydediliyor'**
  String get stepSave;

  /// No description provided for @stepPending.
  ///
  /// In tr, this message translates to:
  /// **'Bekliyor'**
  String get stepPending;

  /// No description provided for @stepSkipped.
  ///
  /// In tr, this message translates to:
  /// **'Atlandı'**
  String get stepSkipped;

  /// No description provided for @stepFailed.
  ///
  /// In tr, this message translates to:
  /// **'Başarısız'**
  String get stepFailed;

  /// No description provided for @errorBadRequest.
  ///
  /// In tr, this message translates to:
  /// **'İstek geçersiz. Projede onaylı veri olduğundan emin olun.'**
  String get errorBadRequest;

  /// No description provided for @errorUnauthorized.
  ///
  /// In tr, this message translates to:
  /// **'Oturumunuzun süresi doldu. Lütfen yeniden giriş yapın.'**
  String get errorUnauthorized;

  /// No description provided for @errorForbidden.
  ///
  /// In tr, this message translates to:
  /// **'Bu işlem için yetkiniz yok.'**
  String get errorForbidden;

  /// No description provided for @errorNotFound.
  ///
  /// In tr, this message translates to:
  /// **'Kayıt bulunamadı.'**
  String get errorNotFound;

  /// No description provided for @errorConflict.
  ///
  /// In tr, this message translates to:
  /// **'Bu kayıt az önce değişti. Yenileyip tekrar deneyin.'**
  String get errorConflict;

  /// No description provided for @errorUpstream.
  ///
  /// In tr, this message translates to:
  /// **'Yapay zekâ servisi şu an yoğun. Biraz sonra tekrar deneyin.'**
  String get errorUpstream;

  /// No description provided for @errorTooLarge.
  ///
  /// In tr, this message translates to:
  /// **'İstek çok büyük.'**
  String get errorTooLarge;

  /// No description provided for @reportTitle.
  ///
  /// In tr, this message translates to:
  /// **'Rapor'**
  String get reportTitle;

  /// No description provided for @reportNotFound.
  ///
  /// In tr, this message translates to:
  /// **'Rapor bulunamadı ya da görme yetkiniz yok.'**
  String get reportNotFound;

  /// No description provided for @reportLoadError.
  ///
  /// In tr, this message translates to:
  /// **'Rapor yüklenemedi.'**
  String get reportLoadError;

  /// No description provided for @versionLabel.
  ///
  /// In tr, this message translates to:
  /// **'v{version}'**
  String versionLabel(int version);

  /// No description provided for @viewingOldVersion.
  ///
  /// In tr, this message translates to:
  /// **'v{version} görüntüleniyor (güncel: v{current})'**
  String viewingOldVersion(int version, int current);

  /// No description provided for @backToCurrent.
  ///
  /// In tr, this message translates to:
  /// **'Güncel sürüm'**
  String get backToCurrent;

  /// No description provided for @revertToThis.
  ///
  /// In tr, this message translates to:
  /// **'Bu sürüme dön'**
  String get revertToThis;

  /// No description provided for @revertTitle.
  ///
  /// In tr, this message translates to:
  /// **'v{version} sürümüne dönülsün mü?'**
  String revertTitle(int version);

  /// No description provided for @revertBody.
  ///
  /// In tr, this message translates to:
  /// **'Raporun yeni bir sürümü oluşturulur; eski sürümler silinmez.'**
  String get revertBody;

  /// No description provided for @confirm.
  ///
  /// In tr, this message translates to:
  /// **'Onayla'**
  String get confirm;

  /// No description provided for @cancel.
  ///
  /// In tr, this message translates to:
  /// **'Vazgeç'**
  String get cancel;

  /// No description provided for @versionsTitle.
  ///
  /// In tr, this message translates to:
  /// **'Sürümler'**
  String get versionsTitle;

  /// No description provided for @versionCurrent.
  ///
  /// In tr, this message translates to:
  /// **'Güncel'**
  String get versionCurrent;

  /// No description provided for @versionBy.
  ///
  /// In tr, this message translates to:
  /// **'{name} · {date}'**
  String versionBy(String name, String date);

  /// No description provided for @assumptionsTitle.
  ///
  /// In tr, this message translates to:
  /// **'Varsayımlar'**
  String get assumptionsTitle;

  /// No description provided for @notRight.
  ///
  /// In tr, this message translates to:
  /// **'Doğru değil'**
  String get notRight;

  /// No description provided for @notRightPrefix.
  ///
  /// In tr, this message translates to:
  /// **'Şu varsayım doğru değil: \"{assumption}\". '**
  String notRightPrefix(String assumption);

  /// No description provided for @analysisTitle.
  ///
  /// In tr, this message translates to:
  /// **'Analiz'**
  String get analysisTitle;

  /// No description provided for @narrativeMissing.
  ///
  /// In tr, this message translates to:
  /// **'Bu sürüm için analiz yok.'**
  String get narrativeMissing;

  /// No description provided for @suggestionsTitle.
  ///
  /// In tr, this message translates to:
  /// **'Devam etmek için'**
  String get suggestionsTitle;

  /// No description provided for @refineHint.
  ///
  /// In tr, this message translates to:
  /// **'Raporu değiştirin: örn. sadece Marmara\'yı göster'**
  String get refineHint;

  /// No description provided for @refineSend.
  ///
  /// In tr, this message translates to:
  /// **'Uygula'**
  String get refineSend;

  /// No description provided for @blockRefine.
  ///
  /// In tr, this message translates to:
  /// **'Bu bölümü değiştir'**
  String get blockRefine;

  /// No description provided for @blockRefineTitle.
  ///
  /// In tr, this message translates to:
  /// **'{title} — değişiklik'**
  String blockRefineTitle(String title);

  /// No description provided for @blockRefineHint.
  ///
  /// In tr, this message translates to:
  /// **'Örn. pasta grafiğe çevir, ilk 10 ile sınırla'**
  String get blockRefineHint;

  /// No description provided for @aiDetails.
  ///
  /// In tr, this message translates to:
  /// **'Yapay zekâ ne yaptı?'**
  String get aiDetails;

  /// No description provided for @aiDetailsRun.
  ///
  /// In tr, this message translates to:
  /// **'Süre {duration} · {rows} satır okundu · {tokens} token'**
  String aiDetailsRun(String duration, String rows, String tokens);

  /// No description provided for @aiDetailsBlock.
  ///
  /// In tr, this message translates to:
  /// **'{rows} satır · {duration}'**
  String aiDetailsBlock(String rows, String duration);

  /// No description provided for @repairsTitle.
  ///
  /// In tr, this message translates to:
  /// **'Düzeltilen sorgular'**
  String get repairsTitle;

  /// No description provided for @copySql.
  ///
  /// In tr, this message translates to:
  /// **'SQL\'i kopyala'**
  String get copySql;

  /// No description provided for @copied.
  ///
  /// In tr, this message translates to:
  /// **'Kopyalandı'**
  String get copied;

  /// No description provided for @blockError.
  ///
  /// In tr, this message translates to:
  /// **'Bu bölüm çalıştırılamadı.'**
  String get blockError;

  /// No description provided for @blockEmpty.
  ///
  /// In tr, this message translates to:
  /// **'Bu bölüm için veri yok.'**
  String get blockEmpty;

  /// No description provided for @blockLoading.
  ///
  /// In tr, this message translates to:
  /// **'Hazırlanıyor…'**
  String get blockLoading;

  /// No description provided for @tableTruncated.
  ///
  /// In tr, this message translates to:
  /// **'İlk {shown} satır gösteriliyor ({total} satır).'**
  String tableTruncated(int shown, String total);

  /// No description provided for @kpiChange.
  ///
  /// In tr, this message translates to:
  /// **'{change} önceki döneme göre'**
  String kpiChange(String change);

  /// No description provided for @clarifyAnswerHint.
  ///
  /// In tr, this message translates to:
  /// **'Ya da kendi yanıtınızı yazın'**
  String get clarifyAnswerHint;

  /// No description provided for @clarifySend.
  ///
  /// In tr, this message translates to:
  /// **'Yanıtla'**
  String get clarifySend;

  /// No description provided for @clarifyViewerOnly.
  ///
  /// In tr, this message translates to:
  /// **'Yapay zekâ netleştirme bekliyor; rapor sahibi yanıtlayabilir.'**
  String get clarifyViewerOnly;

  /// No description provided for @runFailed.
  ///
  /// In tr, this message translates to:
  /// **'Rapor çalıştırılamadı.'**
  String get runFailed;

  /// No description provided for @voiceRefine.
  ///
  /// In tr, this message translates to:
  /// **'Sesle değiştir'**
  String get voiceRefine;

  /// No description provided for @librarySearch.
  ///
  /// In tr, this message translates to:
  /// **'Rapor veya kişi ara'**
  String get librarySearch;

  /// No description provided for @filterAll.
  ///
  /// In tr, this message translates to:
  /// **'Tümü'**
  String get filterAll;

  /// No description provided for @filterSaved.
  ///
  /// In tr, this message translates to:
  /// **'Kaydedilenler'**
  String get filterSaved;

  /// No description provided for @filterMine.
  ///
  /// In tr, this message translates to:
  /// **'Benim'**
  String get filterMine;

  /// No description provided for @libraryTab.
  ///
  /// In tr, this message translates to:
  /// **'Raporlar'**
  String get libraryTab;

  /// No description provided for @historyTab.
  ///
  /// In tr, this message translates to:
  /// **'Geçmişim'**
  String get historyTab;

  /// No description provided for @libraryEmpty.
  ///
  /// In tr, this message translates to:
  /// **'Henüz rapor yok.'**
  String get libraryEmpty;

  /// No description provided for @libraryEmptyAnalyst.
  ///
  /// In tr, this message translates to:
  /// **'İlk sorunuzu Sor sekmesinden sorun.'**
  String get libraryEmptyAnalyst;

  /// No description provided for @libraryEmptyViewer.
  ///
  /// In tr, this message translates to:
  /// **'Paylaşılan (kaydedilen) raporlar burada görünür.'**
  String get libraryEmptyViewer;

  /// No description provided for @libraryNoMatch.
  ///
  /// In tr, this message translates to:
  /// **'Aramanızla eşleşen rapor yok.'**
  String get libraryNoMatch;

  /// No description provided for @historyEmpty.
  ///
  /// In tr, this message translates to:
  /// **'Henüz bir rapor çalıştırmadınız.'**
  String get historyEmpty;

  /// No description provided for @savedBadge.
  ///
  /// In tr, this message translates to:
  /// **'Kaydedildi'**
  String get savedBadge;

  /// No description provided for @ownerAndTime.
  ///
  /// In tr, this message translates to:
  /// **'{owner} · {time}'**
  String ownerAndTime(String owner, String time);

  /// No description provided for @runSucceeded.
  ///
  /// In tr, this message translates to:
  /// **'Başarılı'**
  String get runSucceeded;

  /// No description provided for @runFailedShort.
  ///
  /// In tr, this message translates to:
  /// **'Başarısız'**
  String get runFailedShort;

  /// No description provided for @runRunning.
  ///
  /// In tr, this message translates to:
  /// **'Çalışıyor'**
  String get runRunning;

  /// No description provided for @runClarify.
  ///
  /// In tr, this message translates to:
  /// **'Netleştirme bekliyor'**
  String get runClarify;

  /// No description provided for @runScheduled.
  ///
  /// In tr, this message translates to:
  /// **'Zamanlanmış'**
  String get runScheduled;

  /// No description provided for @neverRun.
  ///
  /// In tr, this message translates to:
  /// **'Henüz çalıştırılmadı'**
  String get neverRun;

  /// No description provided for @rerun.
  ///
  /// In tr, this message translates to:
  /// **'Yeniden çalıştır'**
  String get rerun;

  /// No description provided for @rerunning.
  ///
  /// In tr, this message translates to:
  /// **'Yeniden çalıştırılıyor…'**
  String get rerunning;

  /// No description provided for @rerunDone.
  ///
  /// In tr, this message translates to:
  /// **'Rapor güncel verilerle yeniden çalıştırıldı.'**
  String get rerunDone;

  /// No description provided for @sharePdf.
  ///
  /// In tr, this message translates to:
  /// **'PDF olarak paylaş'**
  String get sharePdf;

  /// No description provided for @pdfPreparing.
  ///
  /// In tr, this message translates to:
  /// **'PDF hazırlanıyor…'**
  String get pdfPreparing;

  /// No description provided for @pdfError.
  ///
  /// In tr, this message translates to:
  /// **'PDF oluşturulamadı.'**
  String get pdfError;

  /// No description provided for @moreActions.
  ///
  /// In tr, this message translates to:
  /// **'Diğer işlemler'**
  String get moreActions;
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

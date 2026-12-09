import 'package:flutter/services.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';

/// Hands a PDF to the system share sheet (AirDrop, Mail, Files…).
abstract interface class PdfShare {
  Future<void> share(Uint8List bytes, String filename);
}

class SystemPdfShare implements PdfShare {
  @override
  Future<void> share(Uint8List bytes, String filename) => Printing.sharePdf(bytes: bytes, filename: filename);
}

/// Inter from the app bundle: covers Turkish letters and ₺, and works offline.
Future<({pw.Font regular, pw.Font bold})> loadPdfFonts() async => (
      regular: pw.Font.ttf(await rootBundle.load('assets/fonts/Inter-Regular.ttf')),
      bold: pw.Font.ttf(await rootBundle.load('assets/fonts/Inter-SemiBold.ttf')),
    );

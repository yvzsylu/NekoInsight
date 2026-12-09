import 'dart:typed_data';

import 'package:intl/intl.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;

import 'format.dart';
import 'report.dart';

const _pdfRows = 50;

/// A shareable PDF of a report version: title, question, KPIs, chart data and tables (first
/// 50 rows), the analysis and assumptions. Charts are printed as their data, which stays exact.
Future<Uint8List> buildReportPdf(
  ReportDetail detail, {
  required pw.Font regular,
  required pw.Font bold,
  DateTime? now,
}) {
  final spec = detail.spec!;
  final result = detail.run?.result;
  final generated = DateFormat.yMMMd('tr_TR').add_Hm().format((now ?? DateTime.now()).toUtc().add(const Duration(hours: 3)));
  final doc = pw.Document(title: spec.title, author: 'NekoInsight', creator: 'NekoInsight');
  final accent = PdfColor.fromHex('#5B4BFF');
  final muted = PdfColor.fromHex('#6B6B78');

  pw.Widget table(List<String> columns, BlockResult r) {
    final rows = r.rows.take(_pdfRows).toList();
    return pw.Column(
      crossAxisAlignment: pw.CrossAxisAlignment.start,
      children: [
        pw.TableHelper.fromTextArray(
          headers: columns,
          data: [for (final row in rows) [for (final c in columns) formatCell(row[c], r.typeOf(c))]],
          headerStyle: pw.TextStyle(font: bold, fontSize: 9),
          cellStyle: const pw.TextStyle(fontSize: 9),
          headerDecoration: const pw.BoxDecoration(color: PdfColors.grey200),
          cellAlignments: {
            for (final (i, c) in columns.indexed)
              if (isNumericType(r.typeOf(c))) i: pw.Alignment.centerRight,
          },
        ),
        if (r.rowCount > rows.length || r.truncated)
          pw.Padding(
            padding: const pw.EdgeInsets.only(top: 4),
            child: pw.Text('İlk ${rows.length} satır (${r.rowCount}${r.truncated ? '+' : ''} satır).', style: pw.TextStyle(fontSize: 8, color: muted)),
          ),
      ],
    );
  }

  pw.Widget block(ReportBlock b) {
    final r = result?.resultFor(b.id);
    final pw.Widget body;
    if (r == null || r.error != null) {
      body = pw.Text(r == null ? 'Sonuç yok.' : 'Bu bölüm çalıştırılamadı.', style: pw.TextStyle(color: muted));
    } else if (r.rows.isEmpty) {
      body = pw.Text('Bu bölüm için veri yok.', style: pw.TextStyle(color: muted));
    } else {
      body = switch (b) {
        final KpiBlock k => pw.Text(_kpi(k, r), style: pw.TextStyle(font: bold, fontSize: 20)),
        final ChartBlock c => table([c.x, if (c.series != null && c.chart != ChartKind.pie) c.series!, ...c.y], r),
        final TableBlock t => table(t.columns?.where(r.columns.map((c) => c.name).contains).toList() ?? [for (final c in r.columns) c.name], r),
      };
    }
    return pw.Container(
      margin: const pw.EdgeInsets.only(bottom: 14),
      child: pw.Column(
        crossAxisAlignment: pw.CrossAxisAlignment.start,
        children: [pw.Text(b.title, style: pw.TextStyle(font: bold, fontSize: 12)), pw.SizedBox(height: 6), body],
      ),
    );
  }

  pw.Widget rich(List<(String, bool)> spans) => pw.RichText(
        text: pw.TextSpan(children: [for (final (t, isBold) in spans) pw.TextSpan(text: t, style: isBold ? pw.TextStyle(font: bold) : null)]),
      );

  final narrative = detail.narrative;
  doc.addPage(
    pw.MultiPage(
      pageFormat: PdfPageFormat.a4,
      margin: const pw.EdgeInsets.all(36),
      theme: pw.ThemeData.withFont(base: regular, bold: bold),
      header: (context) => pw.Row(
        mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
        children: [
          pw.Text('NekoInsight', style: pw.TextStyle(font: bold, color: accent, fontSize: 10)),
          pw.Text('v${detail.version} · $generated', style: pw.TextStyle(color: muted, fontSize: 9)),
        ],
      ),
      footer: (context) => pw.Align(
        alignment: pw.Alignment.centerRight,
        child: pw.Text('${context.pageNumber}/${context.pagesCount}', style: pw.TextStyle(color: muted, fontSize: 9)),
      ),
      build: (context) => [
        pw.SizedBox(height: 8),
        pw.Text(spec.title, style: pw.TextStyle(font: bold, fontSize: 20)),
        pw.SizedBox(height: 4),
        pw.Text(spec.question, style: pw.TextStyle(color: muted)),
        pw.SizedBox(height: 16),
        for (final b in spec.blocks) block(b),
        if (narrative != null) ...[
          pw.Text('Analiz', style: pw.TextStyle(font: bold, fontSize: 13)),
          pw.SizedBox(height: 6),
          for (final part in parseNarrative(narrative))
            pw.Padding(
              padding: const pw.EdgeInsets.only(bottom: 6),
              child: switch (part) {
                NarrativeParagraph(:final spans) => rich(spans),
                NarrativeBullets(:final items) => pw.Column(
                    crossAxisAlignment: pw.CrossAxisAlignment.start,
                    children: [for (final item in items) pw.Bullet(text: item.map((s) => s.$1).join())],
                  ),
              },
            ),
        ],
        if (spec.assumptions.isNotEmpty) ...[
          pw.SizedBox(height: 8),
          pw.Text('Varsayımlar', style: pw.TextStyle(font: bold, fontSize: 13)),
          pw.SizedBox(height: 4),
          for (final a in spec.assumptions) pw.Bullet(text: a),
        ],
      ],
    ),
  );
  return doc.save();
}

String _kpi(KpiBlock k, BlockResult r) {
  final v = toNumber(r.rows.first[k.valueColumn]);
  return v == null ? '–' : formatValue(v, k.format);
}

/// File name from the title: Turkish letters folded, safe characters only.
String pdfFileName(String title) {
  const map = {'ş': 's', 'Ş': 'S', 'ğ': 'g', 'Ğ': 'G', 'ı': 'i', 'İ': 'I', 'ç': 'c', 'Ç': 'C', 'ö': 'o', 'Ö': 'O', 'ü': 'u', 'Ü': 'U'};
  final folded = title.split('').map((c) => map[c] ?? c).join();
  final slug = folded.replaceAll(RegExp(r'[^A-Za-z0-9]+'), '-').replaceAll(RegExp(r'^-+|-+$'), '').toLowerCase();
  final short = slug.length > 60 ? slug.substring(0, 60) : slug;
  return '${short.isEmpty ? 'rapor' : short}.pdf';
}

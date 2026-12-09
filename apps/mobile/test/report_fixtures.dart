import 'package:neko_insight/data/report.dart';
import 'package:neko_insight/data/run.dart';

/// A spec as report_versions.spec stores it: one block of each type plus an invalid one.
Map<String, Object?> specJson({String title = 'Bölgelere göre ciro', List<String>? blocks, Map<String, Object?>? clarification}) => {
      'title': title,
      'question': 'Bu yıl bölgelere göre toplam ciro',
      'assumptions': ['Ciro, iptal edilmemiş siparişlerin toplamıdır.'],
      'blocks': [
        {'id': 'ciro_kpi', 'type': 'kpi', 'label': 'Toplam ciro', 'sql': 'select 1', 'valueColumn': 'ciro', 'format': 'currency', 'compareColumn': 'onceki'},
        {'id': 'bolge_grafik', 'type': 'chart', 'title': 'Bölgelere göre ciro', 'sql': 'select region, ciro from t', 'chart': 'bar', 'x': 'region', 'y': ['ciro']},
        {'id': 'aylik_trend', 'type': 'chart', 'title': 'Aylık ciro', 'sql': 'select ay, kanal, ciro', 'chart': 'line', 'x': 'ay', 'y': ['ciro'], 'series': 'kanal'},
        {'id': 'kanal_pasta', 'type': 'chart', 'title': 'Kanal payı', 'sql': 'select kanal, ciro', 'chart': 'pie', 'x': 'kanal', 'y': ['ciro']},
        {'id': 'urun_tablo', 'type': 'table', 'title': 'En çok satan ürünler', 'sql': 'select urun, adet', 'columns': ['urun', 'adet']},
        {'id': 'bos', 'type': 'table', 'title': 'Boş bölüm', 'sql': 'select 1 where false'},
        {'id': 'hata', 'type': 'kpi', 'label': 'Hatalı', 'sql': 'select x', 'valueColumn': 'x', 'format': 'number'},
        {'id': 'bozuk', 'type': 'gauge', 'sql': 'select 1'},
      ].where((b) => blocks == null || blocks.contains(b['id'])).toList(),
      'narrative': 'Ciro **Marmara** bölgesinde en yüksek.\n\n- Ege ikinci sırada\n- İç Anadolu üçüncü',
      'suggestions': ['Sadece Marmara ve Ege', 'Aylık kırılım ekle'],
      'clarification': ?clarification,
    };

Map<String, Object?> resultJson() => {
      'blocks': [
        {
          'blockId': 'ciro_kpi', 'sql': 'select 1', 'columns': [{'name': 'ciro', 'type': 'numeric'}, {'name': 'onceki', 'type': 'numeric'}],
          'rows': [{'ciro': '1250000.50', 'onceki': '1000000'}], 'rowCount': 1, 'truncated': false, 'durationMs': 42,
          'repairs': [{'error': 'column "revenue" does not exist', 'sql': 'select revenue'}],
        },
        {
          'blockId': 'bolge_grafik', 'sql': 'select region, ciro from t', 'columns': [{'name': 'region', 'type': 'text'}, {'name': 'ciro', 'type': 'numeric'}],
          'rows': [{'region': 'Marmara', 'ciro': 500}, {'region': 'Ege', 'ciro': 300}], 'rowCount': 2, 'truncated': false, 'durationMs': 30,
        },
        {
          'blockId': 'aylik_trend', 'sql': 'select ay, kanal, ciro', 'columns': [{'name': 'ay', 'type': 'date'}, {'name': 'kanal', 'type': 'text'}, {'name': 'ciro', 'type': 'numeric'}],
          'rows': [
            {'ay': '2026-01-01', 'kanal': 'Bayi', 'ciro': 10}, {'ay': '2026-01-01', 'kanal': 'Online', 'ciro': 5},
            {'ay': '2026-02-01', 'kanal': 'Bayi', 'ciro': 12}, {'ay': '2026-02-01', 'kanal': 'Online', 'ciro': 7},
          ],
          'rowCount': 4, 'truncated': false, 'durationMs': 25,
        },
        {
          'blockId': 'kanal_pasta', 'sql': 'select kanal, ciro', 'columns': [{'name': 'kanal', 'type': 'text'}, {'name': 'ciro', 'type': 'numeric'}],
          'rows': [{'kanal': 'Bayi', 'ciro': 75}, {'kanal': 'Online', 'ciro': 25}], 'rowCount': 2, 'truncated': false, 'durationMs': 20,
        },
        {
          'blockId': 'urun_tablo', 'sql': 'select urun, adet', 'columns': [{'name': 'urun', 'type': 'text'}, {'name': 'adet', 'type': 'bigint'}, {'name': 'gizli', 'type': 'text'}],
          'rows': [{'urun': 'Fren balatası', 'adet': 1520, 'gizli': 'x'}, {'urun': 'Yağ filtresi', 'adet': 980, 'gizli': 'y'}], 'rowCount': 2, 'truncated': false, 'durationMs': 18,
        },
        {'blockId': 'bos', 'sql': 'select 1 where false', 'columns': <Object?>[], 'rows': <Object?>[], 'rowCount': 0, 'truncated': false, 'durationMs': 5},
        {'blockId': 'hata', 'sql': 'select x', 'columns': <Object?>[], 'rows': <Object?>[], 'rowCount': 0, 'truncated': false, 'durationMs': 5, 'error': 'boom'},
      ],
    };

ReportDetail detail({
  int version = 1,
  int current = 1,
  String ownerId = 'user-1',
  RunStatus status = RunStatus.succeeded,
  Map<String, Object?>? spec,
}) {
  final run = ReportRun.fromRow({
    'id': 'run-v$version',
    'report_id': 'r-1',
    'version': version,
    'status': switch (status) {
      RunStatus.needsClarification => 'needs_clarification',
      _ => status.name,
    },
    'steps': [
      for (final k in ['understand', 'plan', 'execute', 'narrate', 'save']) {'key': k, 'status': 'done', 'durationMs': 900},
    ],
    'result': status == RunStatus.succeeded ? resultJson() : null,
    'duration_ms': 3200,
    'llm_tokens': 1843,
    'rows_read': 1250,
  });
  return ReportDetail(
    report: ReportRecord(id: 'r-1', projectId: 'p-neko', ownerId: ownerId, title: 'Rapor', currentVersion: current, isSaved: false),
    version: version,
    spec: ReportSpec.tryParse(spec ?? specJson(title: 'Bölgelere göre ciro (v$version)')),
    run: run,
  );
}

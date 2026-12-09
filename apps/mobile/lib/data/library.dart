import 'run.dart';

class LibraryReport {
  const LibraryReport({
    required this.id,
    required this.title,
    required this.ownerId,
    required this.ownerName,
    required this.isSaved,
    required this.currentVersion,
    required this.updatedAt,
    this.lastRunStatus,
    this.lastRunAt,
  });

  final String id;
  final String title;
  final String ownerId;
  final String ownerName;
  final bool isSaved;
  final int currentVersion;
  final DateTime updatedAt;
  final RunStatus? lastRunStatus;
  final DateTime? lastRunAt;
}

/// A run the user triggered (asked, refined or reran).
class HistoryRun {
  const HistoryRun({
    required this.runId,
    required this.reportId,
    required this.reportTitle,
    required this.version,
    required this.status,
    required this.at,
    required this.scheduled,
  });

  final String runId;
  final String reportId;
  final String reportTitle;
  final int version;
  final RunStatus status;
  final DateTime at;
  final bool scheduled;
}

enum LibraryFilter { all, saved, mine }

/// Turkish lower case, accents dropped, dotless ı as i ("IZMIR" finds "İzmir"), like the console.
String foldTurkish(String text) {
  const map = {
    'I': 'i', 'İ': 'i', 'ı': 'i', 'Ş': 's', 'ş': 's', 'Ğ': 'g', 'ğ': 'g', 'Ü': 'u', 'ü': 'u',
    'Ö': 'o', 'ö': 'o', 'Ç': 'c', 'ç': 'c', 'Â': 'a', 'â': 'a', 'Î': 'i', 'î': 'i', 'Û': 'u', 'û': 'u',
  };
  final buffer = StringBuffer();
  for (final ch in text.split('')) {
    buffer.write(map[ch] ?? ch.toLowerCase());
  }
  return buffer.toString();
}

List<LibraryReport> filterLibrary(List<LibraryReport> reports, String query, LibraryFilter filter, String userId) {
  final terms = foldTurkish(query).split(RegExp(r'\s+')).where((t) => t.isNotEmpty).toList();
  return reports.where((r) {
    if (filter == LibraryFilter.mine && r.ownerId != userId) return false;
    if (filter == LibraryFilter.saved && !r.isSaved) return false;
    final haystack = foldTurkish('${r.title} ${r.ownerName}');
    return terms.every(haystack.contains);
  }).toList();
}

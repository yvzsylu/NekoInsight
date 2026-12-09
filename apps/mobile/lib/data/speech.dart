import 'package:speech_to_text/speech_to_text.dart';

/// Turkish dictation for the question box.
abstract interface class SpeechInput {
  /// False when the device has no recognizer or the user denied permission.
  Future<bool> initialize();

  Future<void> start({required void Function(String text, bool isFinal) onText, required void Function() onDone});

  Future<void> stop();
}

class DeviceSpeechInput implements SpeechInput {
  final _speech = SpeechToText();
  void Function()? _onDone;

  @override
  Future<bool> initialize() async {
    try {
      return await _speech.initialize(
        onStatus: (status) {
          if (status == SpeechToText.doneStatus || status == SpeechToText.notListeningStatus) _onDone?.call();
        },
        onError: (_) => _onDone?.call(),
      );
    } catch (_) {
      return false;
    }
  }

  @override
  Future<void> start({required void Function(String text, bool isFinal) onText, required void Function() onDone}) async {
    _onDone = onDone;
    await _speech.listen(
      onResult: (r) => onText(r.recognizedWords, r.finalResult),
      listenOptions: SpeechListenOptions(
        localeId: 'tr_TR',
        // Audio stays on the device; the attempt fails where on-device Turkish is unavailable.
        onDevice: true,
        partialResults: true,
        cancelOnError: true,
        listenMode: ListenMode.dictation,
        listenFor: const Duration(seconds: 60),
        pauseFor: const Duration(seconds: 4),
      ),
    );
  }

  @override
  Future<void> stop() async {
    _onDone = null;
    await _speech.stop();
  }
}

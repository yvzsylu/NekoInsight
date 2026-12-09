import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/auth_repository.dart';
import '../l10n/app_localizations.dart';
import '../state/providers.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.g.dart';

final _emailPattern = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

String authFailureMessage(AppLocalizations l, AuthFailure failure) => switch (failure) {
      AuthFailure.invalidCredentials => l.errorInvalidCredentials,
      AuthFailure.invalidCode => l.errorInvalidCode,
      AuthFailure.rateLimited => l.errorRateLimited,
      AuthFailure.network => l.errorNetwork,
      AuthFailure.generic => l.errorGeneric,
    };

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

enum _Mode { password, code }

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _code = TextEditingController();
  _Mode _mode = _Mode.password;
  bool _codeSent = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _code.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_form.currentState?.validate() ?? false)) return;
    final auth = ref.read(authRepositoryProvider);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      switch ((_mode, _codeSent)) {
        case (_Mode.password, _):
          await auth.signInWithPassword(email: _email.text, password: _password.text);
        case (_Mode.code, false):
          await auth.sendCode(_email.text);
          if (mounted) setState(() => _codeSent = true);
        case (_Mode.code, true):
          await auth.verifyCode(email: _email.text, code: _code.text);
      }
    } on AuthError catch (e) {
      if (mounted) setState(() => _error = authFailureMessage(AppLocalizations.of(context), e.failure));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final text = Theme.of(context).textTheme;
    final colors = context.neko;
    final submitLabel = switch ((_mode, _codeSent)) {
      (_Mode.password, _) => l.signIn,
      (_Mode.code, false) => l.sendCode,
      (_Mode.code, true) => l.verifyCode,
    };
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(NekoTokens.spaceXl),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Form(
                key: _form,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(l.appTitle, style: text.headlineMedium?.copyWith(fontWeight: FontWeight.w600)),
                    const SizedBox(height: NekoTokens.spaceXs),
                    Text(l.loginSubtitle, style: text.bodyMedium?.copyWith(color: colors.textMuted)),
                    const SizedBox(height: NekoTokens.spaceXl),
                    SegmentedButton<_Mode>(
                      segments: [
                        ButtonSegment(value: _Mode.password, label: Text(l.passwordTab), icon: const Icon(Icons.key_outlined)),
                        ButtonSegment(value: _Mode.code, label: Text(l.codeTab), icon: const Icon(Icons.mail_outline)),
                      ],
                      selected: {_mode},
                      onSelectionChanged: _busy
                          ? null
                          : (s) => setState(() {
                                _mode = s.first;
                                _codeSent = false;
                                _error = null;
                              }),
                    ),
                    const SizedBox(height: NekoTokens.spaceLg),
                    TextFormField(
                      key: const Key('login-email'),
                      controller: _email,
                      enabled: !_busy && !_codeSent,
                      keyboardType: TextInputType.emailAddress,
                      autofillHints: const [AutofillHints.email],
                      autocorrect: false,
                      decoration: InputDecoration(labelText: l.email),
                      validator: (v) => _emailPattern.hasMatch(v?.trim() ?? '') ? null : l.invalidEmail,
                    ),
                    const SizedBox(height: NekoTokens.spaceMd),
                    if (_mode == _Mode.password)
                      TextFormField(
                        key: const Key('login-password'),
                        controller: _password,
                        enabled: !_busy,
                        obscureText: true,
                        autofillHints: const [AutofillHints.password],
                        decoration: InputDecoration(labelText: l.password),
                        validator: (v) => (v ?? '').isEmpty ? l.requiredField : null,
                        onFieldSubmitted: (_) => _submit(),
                      ),
                    if (_mode == _Mode.code && _codeSent) ...[
                      Text(l.codeSent(_email.text.trim()), style: text.bodySmall?.copyWith(color: colors.textMuted)),
                      const SizedBox(height: NekoTokens.spaceSm),
                      TextFormField(
                        key: const Key('login-code'),
                        controller: _code,
                        enabled: !_busy,
                        keyboardType: TextInputType.number,
                        autofillHints: const [AutofillHints.oneTimeCode],
                        maxLength: 6,
                        decoration: InputDecoration(labelText: l.code, counterText: ''),
                        validator: (v) => RegExp(r'^\d{6}$').hasMatch(v?.trim() ?? '') ? null : l.invalidCode,
                        onFieldSubmitted: (_) => _submit(),
                      ),
                    ],
                    if (_error != null) ...[
                      const SizedBox(height: NekoTokens.spaceMd),
                      Text(_error!, key: const Key('login-error'), style: text.bodyMedium?.copyWith(color: colors.danger)),
                    ],
                    const SizedBox(height: NekoTokens.spaceLg),
                    FilledButton(
                      key: const Key('login-submit'),
                      onPressed: _busy ? null : _submit,
                      child: _busy
                          ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2))
                          : Text(submitLabel),
                    ),
                    const SizedBox(height: NekoTokens.spaceLg),
                    Text(l.demoHint, style: text.bodySmall?.copyWith(color: colors.textMuted), textAlign: TextAlign.center),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

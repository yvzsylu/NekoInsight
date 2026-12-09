import 'dart:async';
import 'dart:io';

import 'package:supabase_flutter/supabase_flutter.dart';

enum AuthFailure { invalidCredentials, invalidCode, rateLimited, network, generic }

class AuthError implements Exception {
  const AuthError(this.failure);

  final AuthFailure failure;

  @override
  String toString() => 'AuthError(${failure.name})';
}

/// Sign-in for existing users only: password (demo) or a 6-digit e-mail code.
abstract interface class AuthRepository {
  String? get currentUserId;

  /// Emits the signed-in user id (or null) whenever the auth state changes.
  Stream<String?> userChanges();

  Future<void> signInWithPassword({required String email, required String password});

  Future<void> sendCode(String email);

  Future<void> verifyCode({required String email, required String code});

  Future<void> signOut();
}

/// Maps Supabase Auth errors (https://supabase.com/docs/guides/auth/debugging/error-codes).
AuthFailure classifyAuthError(Object error) {
  if (error is AuthRetryableFetchException || error is SocketException || error is TimeoutException) {
    return AuthFailure.network;
  }
  if (error is AuthException) {
    return switch (error.code) {
      'invalid_credentials' || 'user_not_found' || 'email_not_confirmed' => AuthFailure.invalidCredentials,
      'otp_expired' || 'otp_disabled' => AuthFailure.invalidCode,
      'over_request_rate_limit' || 'over_email_send_rate_limit' => AuthFailure.rateLimited,
      _ => error.statusCode == '429' ? AuthFailure.rateLimited : AuthFailure.generic,
    };
  }
  return AuthFailure.generic;
}

class SupabaseAuthRepository implements AuthRepository {
  SupabaseAuthRepository(this._auth);

  final GoTrueClient _auth;

  @override
  String? get currentUserId => _auth.currentUser?.id;

  @override
  Stream<String?> userChanges() => _auth.onAuthStateChange.map((state) => state.session?.user.id).distinct();

  Future<void> _guard(Future<void> Function() action) async {
    try {
      await action();
    } catch (error) {
      throw AuthError(classifyAuthError(error));
    }
  }

  @override
  Future<void> signInWithPassword({required String email, required String password}) =>
      _guard(() => _auth.signInWithPassword(email: email.trim(), password: password));

  // Public sign-up is off: codes only go to existing users.
  @override
  Future<void> sendCode(String email) => _guard(() => _auth.signInWithOtp(email: email.trim(), shouldCreateUser: false));

  @override
  Future<void> verifyCode({required String email, required String code}) =>
      _guard(() => _auth.verifyOTP(email: email.trim(), token: code.trim(), type: OtpType.email));

  @override
  Future<void> signOut() => _guard(_auth.signOut);
}

import '../data/report_repository.dart';
import '../data/run.dart';
import '../l10n/app_localizations.dart';

String agentErrorMessage(AppLocalizations l, AgentErrorCode code) => switch (code) {
      AgentErrorCode.badRequest => l.errorBadRequest,
      AgentErrorCode.unauthorized => l.errorUnauthorized,
      AgentErrorCode.forbidden => l.errorForbidden,
      AgentErrorCode.notFound => l.errorNotFound,
      AgentErrorCode.conflict => l.errorConflict,
      AgentErrorCode.payloadTooLarge => l.errorTooLarge,
      AgentErrorCode.rateLimited => l.errorRateLimited,
      AgentErrorCode.dailyCapReached => l.errorDailyCap,
      AgentErrorCode.upstreamUnavailable => l.errorUpstream,
      AgentErrorCode.network => l.errorNetwork,
      AgentErrorCode.internal => l.errorGeneric,
    };

String stepLabel(AppLocalizations l, StepKey key) => switch (key) {
      StepKey.understand => l.stepUnderstand,
      StepKey.plan => l.stepPlan,
      StepKey.guard => l.stepGuard,
      StepKey.execute => l.stepExecute,
      StepKey.repair => l.stepRepair,
      StepKey.narrate => l.stepNarrate,
      StepKey.save => l.stepSave,
    };

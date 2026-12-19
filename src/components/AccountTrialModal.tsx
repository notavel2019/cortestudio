import React, { useState } from 'react';
import { Check, LogOut, ShieldCheck, X } from 'lucide-react';
import {
  SUBSCRIPTION_PLANS,
  TrialEvaluation,
  UserAccountRecord,
  WHATSAPP_NUMBER_DISPLAY,
  WHATSAPP_URL,
} from '../editor/subscription';
import { BrandLogo } from './BrandLogo';

interface AccountTrialModalProps {
  open: boolean;
  mode: 'auth' | 'upgrade' | 'account';
  initialPlan?: 'monthly' | 'annual';
  userEmail: string | null;
  account: UserAccountRecord | null;
  trial: TrialEvaluation | null;
  signingIn: boolean;
  updatingPlan: boolean;
  authError: string | null;
  onClose: () => void;
  onSignInGoogle: () => Promise<boolean>;
  onSignOut: () => Promise<void>;
  onSelectPlan: (plan: 'monthly' | 'annual') => Promise<boolean>;
  onContinueDemo?: () => void;
}

export const AccountTrialModal: React.FC<AccountTrialModalProps> = ({
  open,
  mode,
  initialPlan = 'annual',
  userEmail,
  account,
  trial,
  signingIn,
  updatingPlan,
  authError,
  onClose,
  onSignInGoogle,
  onSignOut,
  onSelectPlan,
  onContinueDemo,
}) => {
  const [chosenPlan, setChosenPlan] = useState<'monthly' | 'annual'>(initialPlan);
  const [planSaved, setPlanSaved] = useState<string | null>(null);

  if (!open) return null;

  const isSignedIn = Boolean(userEmail);

  const handleConfirmPlan = async () => {
    const ok = await onSelectPlan(chosenPlan);
    if (ok) {
      setPlanSaved(
        chosenPlan === 'annual'
          ? 'Plano Anual (R$ 60,00/ano) ativado na sua conta.'
          : 'Plano Mensal (R$ 10,00/mês) ativado na sua conta.',
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-lg rounded-3xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-6 sm:p-7 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar janela"
          className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1F2638] hover:text-slate-900 dark:hover:text-white cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <BrandLogo size="sm" />

        {!isSignedIn ? (
          <div className="mt-5">
            <h2
              id="account-modal-title"
              className="font-display text-2xl font-extrabold text-slate-900 dark:text-white"
            >
              Comece seus 7 dias grátis
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Faça login com sua conta Google para liberar todas as ferramentas do CorteStudio por 7 dias sem custo. Depois do teste, continue por R$ 10,00/mês ou R$ 60,00/ano.
            </p>

            <div className="mt-5 space-y-2.5 rounded-2xl border border-slate-200 dark:border-[#252C40] bg-slate-50/80 dark:bg-[#10141F] p-4 text-xs text-slate-700 dark:text-slate-200">
              <div className="flex items-center gap-2">
                <Check className="h-4 w-4 text-[#FF4F38] shrink-0" aria-hidden="true" />
                <span>7 dias gratuitos liberados automaticamente no primeiro acesso</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="h-4 w-4 text-[#FF4F38] shrink-0" aria-hidden="true" />
                <span>Camadas, quadros-chave, efeitos VHS/Glitch, bullet points e exportação</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="h-4 w-4 text-[#FF4F38] shrink-0" aria-hidden="true" />
                <span>Após o teste: R$ 10,00/mês ou R$ 60,00/ano (50% de economia)</span>
              </div>
            </div>

            {authError && (
              <p
                role="alert"
                className="mt-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
              >
                {authError}
              </p>
            )}

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={signingIn}
                onClick={async () => {
                  const ok = await onSignInGoogle();
                  if (ok && mode === 'auth') {
                    onClose();
                  }
                }}
                className="studio-cta inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-2xl px-5 py-3 text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
              >
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.46-1.71 4.28-5.27 4.28-3.17 0-5.76-2.63-5.76-5.86s2.59-5.86 5.76-5.86c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.1 14.69 3.2 12.17 3.2 7.21 3.2 3.2 7.21 3.2 12.5s4.01 9.3 8.97 9.3c5.18 0 8.61-3.64 8.61-8.77 0-.59-.06-1.04-.14-1.48z"
                  />
                </svg>
                <span>{signingIn ? 'Conectando ao Google...' : 'Entrar com Google (7 dias grátis)'}</span>
              </button>

              {onContinueDemo && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onContinueDemo();
                  }}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-2xl border border-slate-200 dark:border-[#2A3248] bg-white dark:bg-[#1A2030] px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#232B40] cursor-pointer"
                >
                  Explorar editor de demonstração antes
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-5">
            <h2
              id="account-modal-title"
              className="font-display text-xl font-extrabold text-slate-900 dark:text-white"
            >
              {trial?.status === 'trial_expired'
                ? 'Seu período de 7 dias terminou'
                : 'Sua conta e plano CorteStudio'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {account?.displayName || 'Conta Google'} · {userEmail}
            </p>

            {trial && (
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#10141F] p-3.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 text-[#FF4F38] shrink-0" aria-hidden="true" />
                <div className="text-xs">
                  <p className="font-bold text-slate-900 dark:text-white">{trial.headline}</p>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">{trial.sublabel}</p>
                </div>
              </div>
            )}

            {/* Plan Selector */}
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {SUBSCRIPTION_PLANS.map((plan) => {
                const selected = chosenPlan === plan.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => {
                      setChosenPlan(plan.id);
                      setPlanSaved(null);
                    }}
                    className={`rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-[#FF4F38] bg-[#FFF4F1] dark:bg-[#FF4F38]/12'
                        : 'border-slate-200 dark:border-[#252C40] bg-white dark:bg-[#191F2E]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {plan.name}
                      </span>
                      {plan.savingsNote && (
                        <span className="text-[11px] font-bold text-[#FF4F38]">
                          {plan.savingsNote}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {plan.formattedPrice}
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {plan.periodLabel}
                      </span>
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {plan.monthlyEquivalent}
                    </p>
                  </button>
                );
              })}
            </div>

            {authError && (
              <p
                role="alert"
                className="mt-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-300"
              >
                {authError}
              </p>
            )}

            {planSaved && (
              <p className="mt-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {planSaved}
              </p>
            )}

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                disabled={updatingPlan}
                onClick={handleConfirmPlan}
                className="studio-cta inline-flex min-h-[46px] flex-1 items-center justify-center rounded-2xl px-5 py-2.5 text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
              >
                {updatingPlan
                  ? 'Salvando plano...'
                  : chosenPlan === 'annual'
                    ? 'Ativar Anual (R$ 60,00/ano)'
                    : 'Ativar Mensal (R$ 10,00/mês)'}
              </button>

              <button
                type="button"
                onClick={async () => {
                  await onSignOut();
                  onClose();
                }}
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 dark:border-[#2A3248] px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1F2638] cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sair</span>
              </button>
            </div>

            <p className="mt-4 text-center text-[11px] text-slate-500 dark:text-slate-400">
              Dúvidas sobre assinatura? Fale no WhatsApp{' '}
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#FF4F38] hover:underline"
              >
                {WHATSAPP_NUMBER_DISPLAY}
              </a>
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

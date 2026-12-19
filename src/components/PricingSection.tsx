import React from 'react';
import { ArrowRight, Check, Sparkles } from 'lucide-react';
import {
  SUBSCRIPTION_PLANS,
  SubscriptionPlanId,
  TrialEvaluation,
} from '../editor/subscription';

interface PricingSectionProps {
  isSignedIn: boolean;
  activePlan: SubscriptionPlanId | null;
  trial: TrialEvaluation | null;
  onStartTrial: () => void;
  onChoosePlan: (plan: 'monthly' | 'annual') => void;
}

export const PricingSection: React.FC<PricingSectionProps> = ({
  isSignedIn,
  activePlan,
  trial,
  onStartTrial,
  onChoosePlan,
}) => {
  return (
    <section
      id="planos"
      className="scroll-mt-24 border-t-2 border-[#191817] bg-[#F0ECE8] py-20 sm:py-24 text-[#191817]"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-3xl">
          <p className="font-condensed text-sm font-extrabold uppercase tracking-[0.14em] text-[#D93E12]">
            Planos simples e transparentes
          </p>
          <h2 className="mt-2 font-condensed text-[clamp(2.4rem,5vw,4rem)] font-black uppercase leading-[0.94] tracking-[-0.01em] text-[#191817] [text-wrap:balance]">
            Teste 7 dias de graça. Depois, escolha sem surpresas.
          </h2>
          <p className="mt-4 max-w-2xl font-editorial text-base leading-relaxed text-[#57534E]">
            Entre com sua conta Google para liberar o estúdio completo por 7 dias sem pagar nada. Quando terminar o teste, ative o mensal ou economize 50% no plano anual.
          </p>
        </div>

        {/* 7-Day Free Trial Highlight Strip — Signature Purple Neo-Brutalist */}
        <div className="neo-shadow mt-10 flex flex-col gap-5 rounded-2xl border-2 border-[#191817] bg-[#7B56A8] p-6 text-white sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-condensed text-xl font-black uppercase tracking-wide text-white">
              <Sparkles className="h-5 w-5 text-[#FDE047] shrink-0" aria-hidden="true" />
              <span>
                {isSignedIn && trial
                  ? trial.headline
                  : 'Teste gratuito de 7 dias ao entrar pelo Google'}
              </span>
            </div>
            <p className="mt-1.5 font-editorial text-sm leading-relaxed text-white/90">
              {isSignedIn && trial
                ? trial.sublabel
                : 'Acesso completo a remoção de silêncios, corte pela transcrição, legendas PT-BR, camadas PiP, limpeza de áudio com auto-ducking e exportação Reels 1080×1920 MP4.'}
            </p>
          </div>

          {!isSignedIn && (
            <button
              type="button"
              onClick={onStartTrial}
              className="neo-btn-orange inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-[#191817] px-6 py-3 font-condensed text-base font-black uppercase tracking-wider text-white shadow-[4px_4px_0px_#191817] whitespace-nowrap cursor-pointer"
            >
              <span>Iniciar 7 dias grátis</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Monthly vs Annual Neo-Brutalist Cards */}
        <div className="mt-8 grid grid-cols-1 gap-7 lg:grid-cols-2">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const isCurrent = isSignedIn && activePlan === plan.id;
            const featured = Boolean(plan.highlighted);

            return (
              <article
                key={plan.id}
                className={`flex flex-col justify-between rounded-2xl border-2 border-[#191817] p-7 sm:p-9 transition-transform duration-200 hover:-translate-y-0.5 ${
                  featured
                    ? 'neo-shadow-orange bg-[#191817] text-white'
                    : 'neo-shadow bg-white text-[#191817]'
                }`}
              >
                <div>
                  <div className="flex items-baseline justify-between gap-3">
                    <h3
                      className={`font-condensed text-2xl font-black uppercase tracking-wide ${
                        featured ? 'text-white' : 'text-[#191817]'
                      }`}
                    >
                      {plan.name}
                    </h3>
                    {plan.savingsNote && (
                      <span className="font-condensed text-sm font-black uppercase tracking-wider text-[#D93E12] whitespace-nowrap">
                        {plan.savingsNote}
                      </span>
                    )}
                  </div>

                  <div className="mt-5 flex items-baseline gap-2">
                    <span
                      className={`font-condensed text-5xl sm:text-6xl font-black tracking-tight tabular-nums ${
                        featured ? 'text-white' : 'text-[#191817]'
                      }`}
                    >
                      {plan.formattedPrice}
                    </span>
                    <span
                      className={`font-editorial text-base font-semibold ${
                        featured ? 'text-[#E2E1D8]/75' : 'text-[#57534E]'
                      }`}
                    >
                      {plan.periodLabel}
                    </span>
                  </div>
                  <p
                    className={`mt-1.5 font-editorial text-xs font-medium ${
                      featured ? 'text-[#E2E1D8]/75' : 'text-[#57534E]'
                    }`}
                  >
                    {plan.monthlyEquivalent} · Após os 7 dias gratuitos
                  </p>

                  <ul
                    className={`mt-6 space-y-3 border-t-2 pt-6 ${
                      featured ? 'border-white/15' : 'border-[#191817]/15'
                    }`}
                  >
                    {plan.features.map((feat) => (
                      <li
                        key={feat}
                        className={`flex items-start gap-2.5 font-editorial text-sm ${
                          featured ? 'text-[#F4F1EC]' : 'text-[#292524]'
                        }`}
                      >
                        <Check
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#D93E12]"
                          aria-hidden="true"
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8">
                  <button
                    type="button"
                    disabled={isCurrent}
                    onClick={() => onChoosePlan(plan.id)}
                    className={`inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl border-2 px-5 py-3 font-condensed text-base font-black uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer disabled:cursor-default ${
                      isCurrent
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : featured
                          ? 'neo-btn-orange border-[#D93E12] text-white'
                          : 'border-[#191817] bg-[#191817] text-white hover:bg-[#D93E12] hover:border-[#D93E12]'
                    }`}
                  >
                    <span>
                      {isCurrent
                        ? 'Plano ativo na sua conta'
                        : isSignedIn
                          ? `Ativar ${plan.name} (${plan.formattedPrice}${plan.periodLabel})`
                          : `Começar 7 dias grátis · ${plan.formattedPrice}${plan.periodLabel}`}
                    </span>
                    {!isCurrent && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};

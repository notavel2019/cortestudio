export type SubscriptionPlanId = 'trial' | 'monthly' | 'annual';

export interface PlanDefinition {
  id: 'monthly' | 'annual';
  name: string;
  priceBrl: 10 | 60;
  formattedPrice: string;
  periodLabel: string;
  monthlyEquivalent: string;
  savingsNote?: string;
  highlighted?: boolean;
  features: string[];
}

export interface UserAccountRecord {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  plan: SubscriptionPlanId;
  planPriceBrl: 0 | 10 | 60;
  trialDays: 7;
  domain: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface TrialEvaluation {
  hasAccess: boolean;
  status: 'trial_active' | 'trial_expired' | 'paid_active';
  plan: SubscriptionPlanId;
  daysRemaining: number;
  hoursRemaining: number;
  trialEndsAtMs: number;
  headline: string;
  sublabel: string;
}

export const TRIAL_DURATION_DAYS = 7 as const;
export const MS_PER_HOUR = 60 * 60 * 1000;
export const MS_PER_DAY = 24 * MS_PER_HOUR;
export const PRIMARY_DOMAIN = 'cortestudio.notavel.com.br';

export const WHATSAPP_NUMBER_DISPLAY = '11.988950327';
export const WHATSAPP_MESSAGE = 'Quero um app exclusivo';
export const WHATSAPP_URL = `https://wa.me/5511988950327?text=${encodeURIComponent(WHATSAPP_MESSAGE)}`;
export const AGENCY_NAME = 'Agência Notável';
export const AGENCY_URL = 'https://www.agencianotavel.com.br';
export const AGENCY_DISPLAY_URL = 'www.agencianotavel.com.br';

export const SUBSCRIPTION_PLANS: PlanDefinition[] = [
  {
    id: 'monthly',
    name: 'Plano Mensal',
    priceBrl: 10,
    formattedPrice: 'R$ 10,00',
    periodLabel: '/mês',
    monthlyEquivalent: 'Cancele quando quiser',
    features: [
      'Removedor de silêncios, corte pelo texto e limpeza de vícios',
      'Legendas automáticas em português com preset CorteStudio Coral',
      'Redução de ruído, voz/música separados e auto-ducking',
      'Camadas PiP, quadros-chave, efeitos e Reels 1080×1920 MP4',
    ],
  },
  {
    id: 'annual',
    name: 'Plano Anual',
    priceBrl: 60,
    formattedPrice: 'R$ 60,00',
    periodLabel: '/ano',
    monthlyEquivalent: 'Equivalente a R$ 5,00/mês',
    savingsNote: 'Economize 50%',
    highlighted: true,
    features: [
      'Todos os recursos do editor sem limites por 12 meses',
      'Economia de R$ 60,00 no ano em relação ao mensal',
      'Transcrição PT-BR, silêncios, limpeza de áudio e exportação MP4',
      'Atualizações contínuas no domínio cortestudio.notavel.com.br',
    ],
  },
];

export function getPlanPriceBrl(plan: SubscriptionPlanId): 0 | 10 | 60 {
  if (plan === 'monthly') return 10;
  if (plan === 'annual') return 60;
  return 0;
}

export function evaluateTrialStatus(
  account: Pick<UserAccountRecord, 'plan' | 'trialDays' | 'createdAtMs'>,
  nowMs: number = Date.now(),
): TrialEvaluation {
  const safeTrialDays = account.trialDays > 0 ? account.trialDays : TRIAL_DURATION_DAYS;
  const trialEndsAtMs = account.createdAtMs + safeTrialDays * MS_PER_DAY;

  if (account.plan === 'monthly' || account.plan === 'annual') {
    const label = account.plan === 'annual' ? 'Plano Anual (R$ 60,00/ano)' : 'Plano Mensal (R$ 10,00/mês)';
    return {
      hasAccess: true,
      status: 'paid_active',
      plan: account.plan,
      daysRemaining: 0,
      hoursRemaining: 0,
      trialEndsAtMs,
      headline: label,
      sublabel: 'Acesso completo ativo na sua conta Google',
    };
  }

  const remainingMs = trialEndsAtMs - nowMs;
  if (remainingMs <= 0) {
    return {
      hasAccess: false,
      status: 'trial_expired',
      plan: 'trial',
      daysRemaining: 0,
      hoursRemaining: 0,
      trialEndsAtMs,
      headline: 'Seu teste grátis de 7 dias terminou',
      sublabel: 'Escolha o plano Mensal (R$ 10,00/mês) ou Anual (R$ 60,00/ano) para continuar.',
    };
  }

  const hoursRemaining = Math.max(1, Math.ceil(remainingMs / MS_PER_HOUR));
  const daysRemaining = Math.max(1, Math.ceil(remainingMs / MS_PER_DAY));
  const dayWord = daysRemaining === 1 ? 'dia restante' : 'dias restantes';

  return {
    hasAccess: true,
    status: 'trial_active',
    plan: 'trial',
    daysRemaining,
    hoursRemaining,
    trialEndsAtMs,
    headline: `Teste grátis · ${daysRemaining} ${dayWord}`,
    sublabel:
      daysRemaining <= 1
        ? `Restam cerca de ${hoursRemaining}h no seu teste gratuito.`
        : 'Após 7 dias: R$ 10,00/mês ou R$ 60,00/ano.',
  };
}

export function sanitizeDisplayName(name: string | null | undefined, email: string): string {
  const candidate = (name ?? '').trim();
  if (candidate.length >= 1) {
    return candidate.slice(0, 120);
  }
  const emailPrefix = email.split('@')[0]?.trim() || 'Criador';
  return emailPrefix.slice(0, 120);
}

export function sanitizePhotoUrl(photoURL: string | null | undefined): string {
  const cleaned = (photoURL ?? '').trim();
  if (!cleaned) return '';
  return cleaned.slice(0, 500);
}

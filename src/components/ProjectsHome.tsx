import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Film,
  FolderPlus,
  MessageCircle,
  Moon,
  Play,
  Plus,
  Scissors,
  Sun,
  Trash2,
  Upload,
  User,
  Zap,
} from 'lucide-react';
import {
  AGENCY_DISPLAY_URL,
  AGENCY_NAME,
  AGENCY_URL,
  PRIMARY_DOMAIN,
  SubscriptionPlanId,
  TrialEvaluation,
  UserAccountRecord,
  WHATSAPP_NUMBER_DISPLAY,
  WHATSAPP_URL,
} from '../editor/subscription';
import { formatTimecode, getProjectDuration } from '../editor/timelineEngine';
import { AspectRatio, VideoProject } from '../editor/types';
import { StudioTheme } from '../hooks/useTheme';
import { LiveEffectsShowcase } from './LiveEffectsShowcase';
import { PricingSection } from './PricingSection';
import { PWAInstallButton } from './PWAInstallButton';

import heroStudioImg from '../assets/images/hero_cortestudio_studio_1797536992534.jpg';
import cardSilenceImg from '../assets/images/card_silence_cut_1797536992272.jpg';
import cardTranscriptImg from '../assets/images/card_transcript_edit_1797536992593.jpg';
import cardCaptionsImg from '../assets/images/card_captions_ptbr_1797536993236.jpg';
import cardPipImg from '../assets/images/card_pip_layers_1797536993671.jpg';
import cardReelsImg from '../assets/images/card_reels_export_1797536994720.jpg';

interface ProjectsHomeProps {
  projects: VideoProject[];
  theme: StudioTheme;
  onToggleTheme: () => void;
  userEmail: string | null;
  account: UserAccountRecord | null;
  trial: TrialEvaluation | null;
  onOpenAuthModal: () => void;
  onOpenAccountModal: (plan?: 'monthly' | 'annual') => void;
  onOpenProject: (id: string) => void;
  onCreateFromFiles: (files: FileList, ratio: AspectRatio) => void;
  onCreateBlankProject: (ratio: AspectRatio) => void;
  onOpenDemoProject: () => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
}

const RATIO_CHOICES: {
  id: AspectRatio;
  label: string;
  hint: string;
  boxClass: string;
}[] = [
  { id: '9:16', label: '9:16', hint: 'Reels', boxClass: 'h-6 w-3.5' },
  { id: '16:9', label: '16:9', hint: 'YouTube', boxClass: 'h-3.5 w-6' },
  { id: '1:1', label: '1:1', hint: 'Feed', boxClass: 'h-5 w-5' },
  { id: '4:5', label: '4:5', hint: 'Instagram', boxClass: 'h-5 w-4' },
];

const PAIN_CARDS = [
  {
    num: '01',
    title: 'Cortar silêncios no braço',
    body: 'Pausas para respirar, travadas na fala e tomadas repetidas comem a maior parte do tempo na linha do tempo.',
    tilt: 'lg:-rotate-1',
  },
  {
    num: '02',
    title: 'Corrigir legenda sem estragar a cena',
    body: 'Na maioria dos editores, editar transcrição mistura corrigir uma palavra com cortar o trecho do vídeo.',
    tilt: 'lg:rotate-1',
  },
  {
    num: '03',
    title: 'Áudio abafado e camadas travadas',
    body: 'Trilha brigando com sua voz, janela PiP ruim de redimensionar e exportação fora do padrão do Reels.',
    tilt: 'lg:-rotate-1',
  },
];

const VISUAL_STRIP_CARDS = [
  {
    tag: 'Silêncio',
    title: 'Sem pausas mortas',
    subtitle: 'Detecta e fecha espaços',
    img: cardSilenceImg,
    tilt: 'lg:-rotate-2',
  },
  {
    tag: 'Transcrição',
    title: 'Corte pelo texto',
    subtitle: 'Apague tomadas repetidas',
    img: cardTranscriptImg,
    tilt: 'lg:rotate-1',
  },
  {
    tag: 'Português',
    title: 'Legendas PT-BR',
    subtitle: 'Editáveis com presets',
    img: cardCaptionsImg,
    tilt: 'lg:-rotate-1',
  },
  {
    tag: 'Multicamada',
    title: 'Camadas & PiP',
    subtitle: 'Arraste, ajuste e mixe',
    img: cardPipImg,
    tilt: 'lg:rotate-2',
  },
  {
    tag: 'Entrega',
    title: 'Reels 1080×1920',
    subtitle: 'Áudio limpo e MP4 1 clique',
    img: cardReelsImg,
    tilt: 'lg:-rotate-1',
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    num: '01',
    title: 'Importe e limpe silêncios',
    body: 'Suba vídeos do PC ou celular, ajuste a duração mínima da pausa e corte espaços mortos preservando pausas de efeito.',
  },
  {
    num: '02',
    title: 'Edite no texto e legende',
    body: 'Use comandos distintos: corrija palavras na legenda mantendo a cena ou exclua frases inteiras cortando vídeo e áudio.',
  },
  {
    num: '03',
    title: 'Monte camadas e limpe áudio',
    body: 'Puxe as alças estilo CapCut, redimensione PiP na tela, controle áudio e efeitos da camada e ative auto-ducking na trilha.',
  },
  {
    num: '04',
    title: 'Exporte Reels em 1 clique',
    body: 'Escolha Reels 1080×1920 MP4, 4:5, 1:1 ou 16:9 e baixe pronto para Instagram, TikTok, YouTube e aulas.',
  },
];

interface FeatureTabItem {
  num: string;
  shortTitle: string;
  headline: string;
  summary: string;
  bullets: string[];
  calloutLabel: string;
  calloutText: string;
  showTranscriptCompare?: boolean;
}

const FEATURE_TABS: FeatureTabItem[] = [
  {
    num: '01',
    shortTitle: 'Removedor de Silêncio com Prévia',
    headline: 'Corte pausas de vídeo e áudio juntos sem perder o ritmo',
    summary:
      'Defina a duração mínima da pausa, ouça a prévia antes de aplicar e marque pausas dramáticas para preservar. O CorteStudio fecha os espaços automaticamente na timeline.',
    bullets: [
      'Ajuste fino da duração mínima da pausa (ex.: 0,35s a 1,5s)',
      'Prévia instantânea com marcação visual de cada pausa detectada',
      'Botão individual para preservar pausas de efeito intencionais',
    ],
    calloutLabel: 'Resultado na prática',
    calloutText: 'Um vídeo falado de 4 minutos cai para 2m45 dinâmicos em segundos, sem cortes secos.',
  },
  {
    num: '02',
    shortTitle: 'Corrigir Legenda vs. Cortar Vídeo',
    headline: 'Dois comandos claros para nunca apagar uma cena por engano',
    summary:
      'Se a transcrição escreveu uma marca errada, você corrige a legenda sem encostar no vídeo. Se você gravou a mesma frase três vezes, apaga as tomadas ruins junto com imagem e áudio.',
    bullets: [
      'Comandos separados e identificados desde a primeira tela',
      'Edição palavra por palavra na transcrição sincronizada',
      'Fechamento automático de lacunas ao excluir uma tomada repetida',
    ],
    calloutLabel: 'Decisão de produto',
    calloutText: 'Zero confusão entre ajustar texto de legenda e fazer corte real na linha do tempo.',
    showTranscriptCompare: true,
  },
  {
    num: '03',
    shortTitle: 'Legendas Automáticas em Português',
    headline: 'Transcreva, estilize e sincronize legendas com sua identidade',
    summary:
      'Gere legendas em português sincronizadas com a fala, divida frases longas para melhorar a leitura no celular e aplique presets prontos como CorteStudio Coral, Reels Destaque e Aula.',
    bullets: [
      'Destaque palavra por palavra para retenção em Reels e TikTok',
      'Divisão rápida de frases longas e ajuste de posição na tela',
      'Presets prontos com cores, fundo e fonte de alta leitura',
    ],
    calloutLabel: 'Pronto para celular',
    calloutText: 'Legendas posicionadas dentro da área segura para não bater nos botões do Instagram.',
  },
  {
    num: '04',
    shortTitle: 'Vícios de Linguagem (“ééé”, “ahn”, “né?”)',
    headline: 'Destaque expressões candidatas ao corte e decida com 1 clique',
    summary:
      'O detector analisa sua fala em português, destaca “ééé”, “ahn”, “hum”, “tipo” e “né?” com botão de escuta rápida para você escolher exatamente quais remover.',
    bullets: [
      'Lista filtrada de vícios de linguagem comuns no português brasileiro',
      'Escuta individual antes de cortar cada ocorrência',
      'Remoção sincronizada de áudio, imagem e legenda',
    ],
    calloutLabel: 'Fala mais firme',
    calloutText: 'Ideal para aulas gravadas de primeira e demonstrações de produtos sem teleprompter.',
  },
  {
    num: '05',
    shortTitle: 'Limpeza de Áudio e Auto-Ducking',
    headline: 'Voz sempre na frente, mesmo quando a trilha musical entra',
    summary:
      'Reduza ruído de ambiente, ajuste o ganho da voz separado da música de fundo e ative o auto-ducking para abaixar a trilha automaticamente sempre que você fala.',
    bullets: [
      'Redução de ruído de fundo para gravações sem estúdio acústico',
      'Controles independentes de volume para Voz, Música e camadas PiP',
      'Auto-ducking inteligente para demonstrações e tutoriais narrados',
    ],
    calloutLabel: 'Clareza profissional',
    calloutText: 'Sua explicação continua cristalina do primeiro ao último segundo do vídeo.',
  },
  {
    num: '06',
    shortTitle: 'Timeline CapCut + Camadas PiP Completas',
    headline: 'Puxe as alças de tempo, arraste livremente e redimensione PiP na tela',
    summary:
      'Aumente ou diminua o tempo de tela de qualquer vídeo, imagem, texto ou áudio puxando as setas laterais estilo CapCut — sem precisar cortar. Redimensione PiP pelos 4 cantos e controle áudio e efeitos da camada.',
    bullets: [
      'Alças com setas esquerda/direita para encurtar ou estender duração na hora',
      'Arraste horizontal livre para reposicionar qualquer camada na linha do tempo',
      'PiP com alças nos 4 cantos, controle de volume (0–200%), mudo e filtros/efeitos próprios',
    ],
    calloutLabel: 'Controle tátil',
    calloutText: 'Mostre um close do produto ou seu rosto no canto com o mesmo conforto do CapCut.',
  },
  {
    num: '07',
    shortTitle: 'Velocidade, Congelar Quadro e Reels MP4',
    headline: 'Acelere etapas longas, congele detalhes e exporte em 1 clique',
    summary:
      'Acelere montagens demoradas, desacelere um detalhe importante ou congele um quadro enquanto explica. Na hora de salvar, use o preset Reels 1080×1920 MP4 com um toque.',
    bullets: [
      'Controle de velocidade de 0.25x até 4x + congelar quadro (Freeze Frame)',
      'Reenquadramento instantâneo entre 9:16, 4:5, 1:1 e 16:9',
      'Exportação MP4 otimizada com preset 1 clique Reels 1080×1920',
    ],
    calloutLabel: 'Pronto para publicar',
    calloutText: 'Roda direto no navegador do PC e Android — e pode ser instalado como app PWA.',
  },
];

const FAQ_ITEMS = [
  {
    q: 'Como funciona o teste grátis de 7 dias?',
    a: 'Basta entrar com sua conta Google. Você recebe 7 dias completos com acesso a todos os recursos do CorteStudio sem cobrança inicial. Depois do período, escolhe entre R$ 10,00/mês ou R$ 60,00/ano.',
  },
  {
    q: 'Preciso baixar algum programa pesado no computador?',
    a: 'Não. O CorteStudio roda direto no navegador no PC, Mac ou celular Android. Se quiser abrir como aplicativo em janela própria, basta clicar em "Instalar App" na seção de projetos.',
  },
  {
    q: 'Qual a diferença entre "Corrigir legenda" e "Cortar trecho do vídeo"?',
    a: 'Em "Corrigir legenda", você ajusta apenas o texto exibido na tela (por exemplo, "Tramontinha" para "Tramontina") preservando a cena intacta. Em "Cortar trecho do vídeo", você exclui uma frase gravada duas vezes removendo imagem, áudio e legenda juntos.',
  },
  {
    q: 'Consigo ajustar camadas PiP e tempo de tela sem precisar cortar?',
    a: 'Sim. Todas as camadas de vídeo, imagem, texto e áudio têm alças laterais com setas estilo CapCut para aumentar ou diminuir o tempo de tela e podem ser arrastadas livremente na timeline. Camadas PiP também têm redimensionamento nos 4 cantos, volume próprio e efeitos visuais.',
  },
  {
    q: 'Posso exportar pronto para Instagram Reels e TikTok?',
    a: 'Sim. O CorteStudio já traz o preset de 1 clique "Reels 1080 × 1920 MP4", além de suporte completo a 4:5, 1:1 e 16:9.',
  },
];

export const ProjectsHome: React.FC<ProjectsHomeProps> = ({
  projects,
  theme,
  onToggleTheme,
  userEmail,
  account,
  trial,
  onOpenAuthModal,
  onOpenAccountModal,
  onOpenProject,
  onCreateFromFiles,
  onCreateBlankProject,
  onOpenDemoProject,
  onDuplicateProject,
  onDeleteProject,
}) => {
  const [selectedRatio, setSelectedRatio] = useState<AspectRatio>('9:16');
  const [isDragOver, setIsDragOver] = useState(false);
  const [activeFeatureIdx, setActiveFeatureIdx] = useState(0);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isSignedIn = Boolean(userEmail);
  const activePlan: SubscriptionPlanId | null = account?.plan ?? null;
  const firstName = (account?.displayName || userEmail || 'Conta').split(' ')[0];
  const currentFeature = FEATURE_TABS[activeFeatureIdx] ?? FEATURE_TABS[0];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onCreateFromFiles(e.target.files, selectedRatio);
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onCreateFromFiles(e.dataTransfer.files, selectedRatio);
    }
  };

  return (
    <div className="font-editorial min-h-dvh bg-[#191817] text-[#191817] overflow-x-clip">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,image/*"
        multiple
        className="hidden"
        onChange={handleFileChange}
        aria-label="Selecionar vídeos ou fotos do dispositivo"
      />

      {/* Floating Pill-Island Top Navigation — Strict 3-Zone Contract */}
      <header className="fixed inset-x-0 top-3 z-40 px-3 sm:px-6">
        <div className="mx-auto flex h-14 sm:h-16 max-w-5xl items-center justify-between gap-4 rounded-xl border-2 border-[#191817] bg-[#F0ECE8]/95 px-3.5 sm:px-5 shadow-[0_12px_32px_rgba(0,0,0,0.32)] backdrop-blur-md">
          {/* Zone 1: Clean Brand Lockup */}
          <a
            href="#inicio"
            aria-label="CorteStudio Início"
            className="inline-flex items-center gap-2.5 shrink-0"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-[#191817] bg-[#D93E12] text-white">
              <Scissors className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-condensed text-2xl font-black uppercase tracking-tight leading-none text-[#191817]">
              Corte<span className="text-[#D93E12]">Studio</span>
            </span>
          </a>

          {/* Zone 2: 4 Clean Single-Line Anchor Links */}
          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7 text-sm font-semibold text-[#191817]/80"
          >
            <a
              href="#como-funciona"
              className="hover:text-[#D93E12] transition-colors whitespace-nowrap shrink-0"
            >
              Como funciona
            </a>
            <a
              href="#recursos"
              className="hover:text-[#D93E12] transition-colors whitespace-nowrap shrink-0"
            >
              Recursos
            </a>
            <a
              href="#projetos"
              className="hover:text-[#D93E12] transition-colors whitespace-nowrap shrink-0"
            >
              Projetos
            </a>
            <a
              href="#planos"
              className="hover:text-[#D93E12] transition-colors whitespace-nowrap shrink-0"
            >
              Planos
            </a>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            {isSignedIn ? (
              <button
                type="button"
                onClick={() => onOpenAccountModal()}
                className="inline-flex min-h-[40px] max-w-[200px] items-center gap-2 rounded-lg border-2 border-[#191817] bg-white px-3.5 py-1.5 text-xs font-bold text-[#191817] hover:bg-[#E2E1D8] transition-colors whitespace-nowrap cursor-pointer"
              >
                <User className="h-3.5 w-3.5 text-[#D93E12] shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {firstName}
                  {trial?.status === 'trial_active' ? ` · ${trial.daysRemaining}d grátis` : ''}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="neo-btn-orange inline-flex min-h-[40px] items-center justify-center rounded-lg border-2 border-[#191817] px-4 py-1.5 font-condensed text-sm font-black uppercase tracking-wider text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                Entrar com Google
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="inicio">
        {/* BAND 1: Full-Bleed Dark Editorial Hero + Torn-Paper Bottom Edge */}
        <section className="relative flex min-h-[84vh] flex-col justify-end overflow-hidden bg-[#191817] pt-28 pb-20 sm:pt-32 sm:pb-24 text-white">
          {/* Background Studio Photography */}
          <img
            src={heroStudioImg}
            alt="Estúdio de edição CorteStudio com timeline de vídeo e microfone"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-55"
          />
          {/* Deep Editorial Scrims for Razor-Sharp Typography Contrast */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#191817] via-[#191817]/82 to-[#191817]/30"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#191817] via-[#191817]/35 to-[#191817]/65"
          />

          <div className="relative z-10 mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-end">
              {/* Left Column: Kicker + Massive Condensed H1 + 2x2 Checks */}
              <div className="lg:col-span-7">
                <p className="font-condensed text-sm sm:text-base font-extrabold uppercase tracking-[0.14em] text-[#E2E1D8]">
                  Editor online e móvel para{' '}
                  <span className="text-[#D93E12]">Reels, aulas e produtos</span>
                </p>

                <h1 className="mt-3 font-condensed text-[clamp(2.85rem,6.5vw,5.25rem)] font-black uppercase leading-[0.92] tracking-[-0.015em] text-white [text-wrap:balance]">
                  Pare de perder horas cortando pausas e legendando no braço.
                </h1>

                <div className="mt-7 grid grid-cols-1 gap-2.5 sm:grid-cols-2 max-w-xl">
                  {[
                    'Remove silêncios automaticamente',
                    'Corta o vídeo pelo texto',
                    'Legendas PT-BR editáveis',
                    'Reels 1080×1920 MP4 em 1 clique',
                  ].map((item) => (
                    <div
                      key={item}
                      className="flex items-center gap-2 font-editorial text-sm font-medium text-[#F4F1EC]"
                    >
                      <Check className="h-4 w-4 shrink-0 text-[#D93E12]" aria-hidden="true" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right Column: Editorial Pitch + Dual High-Contrast CTAs */}
              <div className="lg:col-span-5 lg:pb-1">
                <p className="font-editorial text-[15px] sm:text-base leading-relaxed text-[#E2E1D8]">
                  O CorteStudio remove silêncios e vícios de linguagem, transcreve para edição pelo texto, limpa o áudio com auto-ducking e traz camadas PiP com arraste estilo CapCut — direto no PC ou celular.
                </p>

                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
                  {isSignedIn ? (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="neo-btn-orange inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border-2 border-[#D93E12] px-6 py-3 font-condensed text-base font-black uppercase tracking-wider text-white whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="h-5 w-5" aria-hidden="true" />
                      <span>Criar novo vídeo</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenAuthModal}
                      className="neo-btn-orange inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border-2 border-[#D93E12] px-6 py-3 font-condensed text-base font-black uppercase tracking-wider text-white whitespace-nowrap cursor-pointer"
                    >
                      <span>Testar 7 dias grátis</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onOpenDemoProject}
                    className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border-2 border-[#F4F1EC] bg-[#F4F1EC] px-5 py-3 font-condensed text-base font-black uppercase tracking-wider text-[#191817] hover:bg-white transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Play className="h-4 w-4 fill-current text-[#D93E12]" aria-hidden="true" />
                    <span>Abrir editor demo</span>
                  </button>
                </div>

                <p className="mt-4 font-editorial text-xs text-[#E2E1D8]/70">
                  7 dias grátis com Google · Depois R$ 10,00/mês ou R$ 60,00/ano · {PRIMARY_DOMAIN}
                </p>
              </div>
            </div>
          </div>

          {/* Signature Torn-Paper / Jagged Editorial Edge into Warm Stone Band */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-10 overflow-hidden leading-none"
          >
            <svg
              viewBox="0 0 1440 36"
              preserveAspectRatio="none"
              className="block h-6 w-full sm:h-8 fill-[#E2E1D8]"
            >
              <path d="M0,18 L32,8 L68,22 L108,10 L152,25 L198,11 L240,21 L292,7 L340,23 L388,12 L438,26 L486,9 L536,21 L590,11 L642,24 L696,8 L748,22 L800,10 L854,25 L910,12 L964,23 L1018,8 L1070,21 L1124,11 L1180,26 L1234,10 L1288,22 L1344,9 L1396,21 L1440,12 L1440,36 L0,36 Z" />
            </svg>
          </div>
        </section>

        {/* BAND 2: Warm Stone (#E2E1D8) — 3 Tilted Signature Purple Problem Cards */}
        <section className="bg-[#E2E1D8] py-20 sm:py-24 text-[#191817]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-3xl text-center">
              <p className="font-condensed text-sm font-extrabold uppercase tracking-[0.14em] text-[#D93E12]">
                O ponto de virada na sua edição
              </p>
              <h2 className="mt-2 font-condensed text-[clamp(2.4rem,5vw,4.15rem)] font-black uppercase leading-[0.94] tracking-[-0.01em] text-[#191817] [text-wrap:balance]">
                Você grava em 10 minutos. Por que passa 2 horas editando?
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
              {PAIN_CARDS.map((card) => (
                <article
                  key={card.num}
                  className={`neo-shadow rounded-2xl border-2 border-[#191817] bg-[#7B56A8] p-7 text-white transition-transform duration-200 hover:rotate-0 hover:-translate-y-1 ${card.tilt}`}
                >
                  <span className="font-condensed text-4xl font-black text-white/35">
                    {card.num}
                  </span>
                  <h3 className="mt-3 font-condensed text-2xl font-black uppercase leading-tight text-white">
                    {card.title}
                  </h3>
                  <p className="mt-3 font-editorial text-sm sm:text-[15px] leading-relaxed text-white/90">
                    {card.body}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* BAND 3: Warm Cream (#F0ECE8) — 5 Tilted Editorial Photography Cards + Interactive Live Showcase */}
        <section
          id="demonstracao"
          className="scroll-mt-24 border-t-2 border-[#191817] bg-[#F0ECE8] py-20 sm:py-24 text-[#191817]"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-3xl text-center">
              <p className="font-condensed text-sm font-extrabold uppercase tracking-[0.14em] text-[#D93E12]">
                Tudo em um estúdio direto no navegador
              </p>
              <h2 className="mt-2 font-condensed text-[clamp(2.4rem,5vw,4.15rem)] font-black uppercase leading-[0.94] tracking-[-0.01em] text-[#191817] [text-wrap:balance]">
                Do vídeo bruto ao Reels publicado na metade do tempo.
              </h2>
            </div>

            {/* 5 Tilted Dark Editorial Cards Strip */}
            <div className="mt-12 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {VISUAL_STRIP_CARDS.map((item) => (
                <div
                  key={item.title}
                  className={`group relative aspect-[3/4] overflow-hidden rounded-2xl border-2 border-[#191817] bg-[#191817] shadow-[5px_5px_0px_#191817] transition-transform duration-200 hover:rotate-0 hover:-translate-y-1 ${item.tilt}`}
                >
                  <img
                    src={item.img}
                    alt={item.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#191817] via-[#191817]/55 to-transparent"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                    <span className="font-condensed text-xs font-extrabold uppercase tracking-[0.14em] text-[#D93E12]">
                      {item.tag}
                    </span>
                    <h3 className="mt-0.5 font-condensed text-xl font-black uppercase leading-tight text-white">
                      {item.title}
                    </h3>
                    <p className="mt-1 font-editorial text-xs text-[#E2E1D8]/85">
                      {item.subtitle}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Embedded Live Interactive Canvas Showcase */}
            <div className="mt-16">
              <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="font-condensed text-sm font-extrabold uppercase tracking-[0.14em] text-[#D93E12]">
                    Demonstração interativa
                  </p>
                  <h3 className="mt-1 font-condensed text-3xl sm:text-4xl font-black uppercase leading-none text-[#191817]">
                    Clique nos recursos e teste o motor ao vivo
                  </h3>
                </div>
                <p className="font-editorial text-sm text-[#57534E]">
                  Alterne cena, recurso e intensidade em tempo real.
                </p>
              </div>

              <LiveEffectsShowcase onTryInEditor={onOpenDemoProject} />
            </div>
          </div>
        </section>

        {/* BAND 4: Full-Width Signature Purple (#7B56A8) — Como Funciona 4 Dark Cards */}
        <section
          id="como-funciona"
          className="scroll-mt-24 border-y-2 border-[#191817] bg-[#7B56A8] py-20 sm:py-24 text-white"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-3xl text-center">
              <p className="font-condensed text-sm font-extrabold uppercase tracking-[0.16em] text-[#F0ECE8]">
                Como funciona na prática
              </p>
              <h2 className="mt-2 font-condensed text-[clamp(2.4rem,5vw,4.15rem)] font-black uppercase leading-[0.94] tracking-[-0.01em] text-white [text-wrap:balance]">
                Quatro passos do arquivo bruto ao MP4 pronto.
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {HOW_IT_WORKS_STEPS.map((step) => (
                <article
                  key={step.num}
                  className="flex flex-col rounded-2xl border-2 border-[#191817] bg-[#191817] p-6 sm:p-7 text-white shadow-[6px_6px_0px_rgba(25,24,23,0.45)]"
                >
                  <span className="font-condensed text-5xl font-black leading-none text-[#D93E12] tabular-nums">
                    {step.num}
                  </span>
                  <div className="my-4 h-px w-full bg-white/15" />
                  <h3 className="font-condensed text-2xl font-black uppercase leading-tight text-white">
                    {step.title}
                  </h3>
                  <p className="mt-3 font-editorial text-sm leading-relaxed text-[#E2E1D8]/85">
                    {step.body}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* BAND 5: Warm Cream (#F0ECE8) — Interactive 7-Feature Tabbed Deep-Dive */}
        <section id="recursos" className="scroll-mt-24 bg-[#F0ECE8] py-20 sm:py-24 text-[#191817]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-3xl">
              <p className="font-condensed text-sm font-extrabold uppercase tracking-[0.14em] text-[#D93E12]">
                As 7 ferramentas essenciais do CorteStudio
              </p>
              <h2 className="mt-2 font-condensed text-[clamp(2.4rem,5vw,4rem)] font-black uppercase leading-[0.94] tracking-[-0.01em] text-[#191817] [text-wrap:balance]">
                Tudo o que quem grava Reels, aulas e demonstrações precisa.
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-7 lg:grid-cols-12 lg:items-start">
              {/* Left Column: Clickable Numbered Selector List */}
              <div
                role="tablist"
                aria-label="Recursos detalhados do CorteStudio"
                className="space-y-2.5 lg:col-span-5"
              >
                {FEATURE_TABS.map((item, idx) => {
                  const active = idx === activeFeatureIdx;
                  return (
                    <button
                      key={item.num}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveFeatureIdx(idx)}
                      className={`flex w-full items-center gap-3.5 rounded-xl border-2 px-4 py-3.5 text-left transition-all cursor-pointer ${
                        active
                          ? 'neo-shadow-sm border-[#191817] bg-white text-[#191817]'
                          : 'border-transparent bg-transparent text-[#57534E] hover:border-[#191817]/20 hover:bg-white/60 hover:text-[#191817]'
                      }`}
                    >
                      <span
                        className={`font-condensed text-xl font-black tabular-nums ${
                          active ? 'text-[#D93E12]' : 'text-[#78716C]'
                        }`}
                      >
                        {item.num}
                      </span>
                      <span className="font-condensed text-lg font-extrabold uppercase tracking-wide leading-tight">
                        {item.shortTitle}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Right Column: Neo-Brutalist Detail Showcase Card */}
              <div
                role="tabpanel"
                className="neo-shadow-lg overflow-hidden rounded-2xl border-2 border-[#191817] bg-white lg:col-span-7"
              >
                <div className="flex items-center justify-between border-b-2 border-[#191817] bg-[#191817] px-6 py-4 text-white">
                  <span className="font-condensed text-sm font-black uppercase tracking-[0.14em] text-[#D93E12]">
                    Recurso {currentFeature.num} de 0{FEATURE_TABS.length}
                  </span>
                  <span className="font-mono text-xs text-[#E2E1D8]/75">
                    {PRIMARY_DOMAIN}
                  </span>
                </div>

                <div className="p-6 sm:p-8">
                  <h3 className="font-condensed text-3xl sm:text-4xl font-black uppercase leading-[0.98] text-[#191817]">
                    {currentFeature.headline}
                  </h3>
                  <p className="mt-4 font-editorial text-sm sm:text-base leading-relaxed text-[#44403C]">
                    {currentFeature.summary}
                  </p>

                  {/* Explicit Side-by-Side Distinction on Feature 02 */}
                  {currentFeature.showTranscriptCompare && (
                    <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      <div className="rounded-xl border-2 border-[#191817] bg-[#F4F1EC] p-4">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                          <span className="font-condensed text-base font-black uppercase text-[#191817] whitespace-nowrap">
                            Corrigir legenda
                          </span>
                          <span className="font-condensed text-xs font-extrabold uppercase tracking-wider text-emerald-700 whitespace-nowrap">
                            Preserva cena
                          </span>
                        </div>
                        <p className="mt-2 font-editorial text-xs leading-relaxed text-[#44403C]">
                          Troque <span className="line-through text-[#78716C]">“Tramontinha”</span> por{' '}
                          <strong className="text-[#191817]">“Tramontina”</strong> mantendo o trecho do vídeo intacto.
                        </p>
                      </div>

                      <div className="rounded-xl border-2 border-[#191817] bg-[#191817] p-4 text-white">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                          <span className="font-condensed text-base font-black uppercase text-white whitespace-nowrap">
                            Cortar vídeo
                          </span>
                          <span className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#D93E12] whitespace-nowrap">
                            Remove tomada
                          </span>
                        </div>
                        <p className="mt-2 font-editorial text-xs leading-relaxed text-[#E2E1D8]/85">
                          Gravou a mesma frase duas vezes? Apague a tomada e feche vídeo, áudio e legenda juntos.
                        </p>
                      </div>
                    </div>
                  )}

                  <ul className="mt-6 space-y-2.5 border-t-2 border-[#191817]/10 pt-5">
                    {currentFeature.bullets.map((bullet) => (
                      <li
                        key={bullet}
                        className="flex items-start gap-2.5 font-editorial text-sm text-[#292524]"
                      >
                        <Check
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#D93E12]"
                          aria-hidden="true"
                        />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-6 flex flex-col gap-4 rounded-xl border-2 border-[#191817] bg-[#E2E1D8]/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <span className="block font-condensed text-xs font-extrabold uppercase tracking-[0.12em] text-[#D93E12]">
                        {currentFeature.calloutLabel}
                      </span>
                      <p className="mt-0.5 font-editorial text-xs sm:text-sm font-medium text-[#191817]">
                        {currentFeature.calloutText}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenDemoProject}
                      className="neo-btn-orange inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl border-2 border-[#191817] px-4 py-2 font-condensed text-sm font-black uppercase tracking-wider text-white whitespace-nowrap cursor-pointer"
                    >
                      <span>Abrir editor</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* BAND 6: Warm Stone (#E2E1D8) — Estúdio de Criação & Meus Projetos */}
        <section
          id="projetos"
          className="scroll-mt-24 border-t-2 border-[#191817] bg-[#E2E1D8] py-20 sm:py-24 text-[#191817]"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-wrap lg:flex-nowrap items-end justify-between gap-4 border-b-2 border-[#191817] pb-5">
              <div>
                <p className="font-condensed text-sm font-extrabold uppercase tracking-[0.14em] text-[#D93E12]">
                  Estúdio de criação
                </p>
                <h2 className="mt-1 font-condensed text-[clamp(2rem,3.8vw,3.15rem)] font-black uppercase leading-[0.95] text-[#191817]">
                  Comece um projeto ou continue editando
                </h2>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono text-xs font-bold text-[#44403C] tabular-nums">
                  {projects.length} {projects.length === 1 ? 'projeto' : 'projetos'}
                </span>
                <PWAInstallButton />
              </div>
            </div>

            {/* Quick-Start Creation Box */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={handleDrop}
              className={`neo-shadow mt-7 rounded-2xl border-2 p-6 sm:p-7 transition-colors ${
                isDragOver
                  ? 'border-[#D93E12] bg-[#FFF4F0]'
                  : 'border-[#191817] bg-white'
              }`}
            >
              <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <span className="block font-condensed text-sm font-extrabold uppercase tracking-wider text-[#57534E]">
                    Escolha a proporção do novo vídeo
                  </span>
                  <div
                    role="group"
                    aria-label="Proporção inicial do projeto"
                    className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4"
                  >
                    {RATIO_CHOICES.map((r) => {
                      const active = selectedRatio === r.id;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setSelectedRatio(r.id)}
                          className={`flex min-h-[58px] items-center gap-2.5 rounded-xl border-2 px-3 py-2 text-left transition-all cursor-pointer ${
                            active
                              ? 'border-[#191817] bg-[#191817] text-white shadow-[3px_3px_0px_#D93E12]'
                              : 'border-[#191817]/20 bg-[#F4F1EC] text-[#191817] hover:border-[#191817]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="flex h-6 w-6 shrink-0 items-center justify-center"
                          >
                            <span
                              className={`block rounded-[3px] border-2 ${r.boxClass} ${
                                active
                                  ? 'border-[#D93E12] bg-[#D93E12]/25'
                                  : 'border-[#57534E]'
                              }`}
                            />
                          </span>
                          <span className="min-w-0">
                            <span className="block font-mono text-xs font-bold tabular-nums">
                              {r.label}
                            </span>
                            <span
                              className={`block text-[11px] truncate ${
                                active ? 'text-[#E2E1D8]/80' : 'text-[#57534E]'
                              }`}
                            >
                              {r.hint}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row lg:flex-col xl:flex-row shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="neo-btn-orange inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border-2 border-[#191817] px-5 py-2.5 font-condensed text-base font-black uppercase tracking-wider text-white shadow-[4px_4px_0px_#191817] whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Novo projeto (arquivos)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onCreateBlankProject(selectedRatio)}
                    className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border-2 border-[#191817] bg-[#F4F1EC] px-5 py-2.5 font-condensed text-base font-black uppercase tracking-wider text-[#191817] hover:bg-[#191817] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <FolderPlus className="h-4 w-4" aria-hidden="true" />
                    <span>Projeto em branco</span>
                  </button>
                </div>
              </div>

              <p className="mt-4 hidden sm:flex items-center gap-1.5 text-xs font-medium text-[#57534E]">
                <Upload className="h-3.5 w-3.5 text-[#D93E12]" aria-hidden="true" />
                <span>Dica no PC: arraste vídeos ou fotos direto para esta caixa para começar na hora.</span>
              </p>
            </div>

            {/* Saved Projects Grid */}
            {projects.length === 0 ? (
              <div className="mt-7 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#191817]/40 bg-[#F0ECE8] px-6 py-12 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-[#191817] bg-[#D93E12] text-white">
                  <Film className="h-6 w-6" aria-hidden="true" />
                </span>
                <h3 className="mt-4 font-condensed text-2xl font-black uppercase text-[#191817]">
                  Nenhum projeto salvo ainda
                </h3>
                <p className="mt-1 max-w-sm text-sm text-[#57534E]">
                  Importe vídeos e fotos da sua galeria ou abra o projeto de demonstração para testar agora.
                </p>
                <button
                  type="button"
                  onClick={onOpenDemoProject}
                  className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-[#191817] bg-white px-5 py-2 font-condensed text-sm font-black uppercase tracking-wider text-[#191817] hover:bg-[#191817] hover:text-white transition-colors cursor-pointer"
                >
                  <Zap className="h-4 w-4 text-[#D93E12]" aria-hidden="true" />
                  <span>Restaurar projeto demo</span>
                </button>
              </div>
            ) : (
              <div className="mt-7 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {projects.map((project) => {
                  const duration = getProjectDuration(project);
                  const cover = project.clips[0];
                  const updatedDate = new Date(project.updatedAt).toLocaleDateString('pt-BR', {
                    day: '2-digit',
                    month: 'short',
                  });

                  return (
                    <article
                      key={project.id}
                      className="group flex flex-col overflow-hidden rounded-2xl border-2 border-[#191817] bg-white shadow-[5px_5px_0px_#191817] transition-transform duration-200 hover:-translate-y-1"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProject(project.id)}
                        aria-label={`Abrir projeto ${project.name}`}
                        className="relative aspect-video w-full overflow-hidden border-b-2 border-[#191817] bg-[#191817] text-left cursor-pointer"
                      >
                        {cover && cover.kind === 'image' ? (
                          <img
                            src={cover.src}
                            alt={`Capa de ${project.name}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                          />
                        ) : cover && cover.kind === 'video' ? (
                          <video
                            src={cover.src}
                            muted
                            playsInline
                            preload="metadata"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center bg-[#252321] text-[#E2E1D8]/60">
                            <Film className="h-7 w-7" aria-hidden="true" />
                            <span className="mt-1.5 text-xs">Projeto sem mídia</span>
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                        <span className="absolute bottom-2.5 right-3 rounded-md bg-[#191817]/90 px-2 py-0.5 font-mono text-xs font-bold text-white tabular-nums">
                          {formatTimecode(duration)}
                        </span>
                      </button>

                      <div className="flex items-center justify-between gap-2 p-4">
                        <button
                          type="button"
                          onClick={() => onOpenProject(project.id)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <h3 className="truncate font-condensed text-xl font-black uppercase tracking-wide text-[#191817] group-hover:text-[#D93E12] transition-colors">
                            {project.name}
                          </h3>
                          <p className="mt-0.5 font-editorial text-xs font-medium text-[#57534E] tabular-nums">
                            {project.aspectRatio} · {project.clips.length}{' '}
                            {project.clips.length === 1 ? 'clipe' : 'clipes'} · {updatedDate}
                          </p>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onDuplicateProject(project.id)}
                            aria-label={`Duplicar projeto ${project.name}`}
                            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-transparent text-[#57534E] transition-colors hover:border-[#191817] hover:bg-[#F4F1EC] hover:text-[#191817] cursor-pointer"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProject(project.id)}
                            aria-label={`Excluir projeto ${project.name}`}
                            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-transparent text-[#57534E] transition-colors hover:border-red-600 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* BAND 7: Warm Cream (#F0ECE8) — Transparent Pricing */}
        <PricingSection
          isSignedIn={isSignedIn}
          activePlan={activePlan}
          trial={trial}
          onStartTrial={onOpenAuthModal}
          onChoosePlan={(plan) => {
            if (!isSignedIn) {
              onOpenAuthModal();
            } else {
              onOpenAccountModal(plan);
            }
          }}
        />

        {/* BAND 8: Deep Charcoal (#191817) — FAQ Accordion + Final CTA & Agência Notável WhatsApp Card */}
        <section className="border-t-2 border-[#191817] bg-[#191817] py-20 sm:py-24 text-white">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
              {/* Left Column: FAQ Accordion */}
              <div className="lg:col-span-7">
                <p className="font-condensed text-sm font-extrabold uppercase tracking-[0.14em] text-[#D93E12]">
                  Tire suas dúvidas
                </p>
                <h2 className="mt-2 font-condensed text-[clamp(2.3rem,4.5vw,3.6rem)] font-black uppercase leading-[0.95] text-white">
                  Perguntas frequentes
                </h2>

                <div className="mt-8 divide-y divide-white/15 border-y border-white/15">
                  {FAQ_ITEMS.map((item, idx) => {
                    const isOpen = openFaqIdx === idx;
                    return (
                      <div key={item.q}>
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                          className="flex w-full items-center justify-between gap-4 py-5 text-left cursor-pointer"
                        >
                          <span className="font-condensed text-xl sm:text-2xl font-extrabold uppercase tracking-wide text-white">
                            {item.q}
                          </span>
                          <ChevronDown
                            className={`h-5 w-5 shrink-0 text-[#D93E12] transition-transform duration-200 ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                        {isOpen && (
                          <p className="pb-5 pr-8 font-editorial text-sm sm:text-[15px] leading-relaxed text-[#E2E1D8]/85">
                            {item.a}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Warm Linen Neo-Brutalist Conversion & Exclusive App Card */}
              <div className="lg:col-span-5">
                <div className="neo-shadow-orange rounded-2xl border-2 border-[#191817] bg-[#F4F1EC] p-7 sm:p-8 text-[#191817]">
                  <p className="font-condensed text-xs font-black uppercase tracking-[0.16em] text-[#D93E12]">
                    Comece agora mesmo
                  </p>
                  <h3 className="mt-2 font-condensed text-3xl sm:text-4xl font-black uppercase leading-[0.95] text-[#191817]">
                    Edite seu próximo Reels em minutos.
                  </h3>
                  <p className="mt-3 font-editorial text-sm leading-relaxed text-[#44403C]">
                    Teste grátis por 7 dias com sua conta Google ou abra o projeto de demonstração para experimentar cada recurso na hora.
                  </p>

                  <div className="mt-6 flex flex-col gap-3">
                    <button
                      type="button"
                      onClick={isSignedIn ? () => fileInputRef.current?.click() : onOpenAuthModal}
                      className="neo-btn-orange inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#191817] px-5 py-3 font-condensed text-base font-black uppercase tracking-wider text-white shadow-[4px_4px_0px_#191817] whitespace-nowrap cursor-pointer"
                    >
                      <span>{isSignedIn ? 'Criar novo vídeo agora' : 'Começar 7 dias grátis com Google'}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={onOpenDemoProject}
                      className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#191817] bg-white px-5 py-2.5 font-condensed text-sm font-black uppercase tracking-wider text-[#191817] hover:bg-[#191817] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Play className="h-4 w-4 fill-current text-[#D93E12]" aria-hidden="true" />
                      <span>Abrir editor demo</span>
                    </button>
                  </div>

                  {/* Agência Notável & Exclusive App WhatsApp Block */}
                  <div className="mt-7 border-t-2 border-[#191817]/15 pt-6">
                    <p className="font-condensed text-xl font-black uppercase text-[#191817]">
                      Precisa de um app exclusivo?
                    </p>
                    <p className="mt-1 font-editorial text-xs leading-relaxed text-[#57534E]">
                      Desenvolvido pela{' '}
                      <a
                        href={AGENCY_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-[#191817] underline decoration-[#D93E12] underline-offset-2 hover:text-[#D93E12]"
                      >
                        <span>{AGENCY_NAME}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>{' '}
                      ({AGENCY_DISPLAY_URL}). Fale direto pelo WhatsApp:
                    </p>

                    <a
                      href={WHATSAPP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#191817] bg-[#25D366] px-4 py-2.5 font-condensed text-base font-black uppercase tracking-wider text-[#191817] hover:brightness-95 transition-all whitespace-nowrap"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden="true" />
                      <span>WhatsApp {WHATSAPP_NUMBER_DISPLAY}</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Obsidian Footer (#121110) */}
      <footer className="border-t border-white/10 bg-[#121110] py-10 text-[#E2E1D8]">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-1">
            <a href="#inicio" className="inline-flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#D93E12] text-white">
                <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="font-condensed text-xl font-black uppercase tracking-tight text-white">
                Corte<span className="text-[#D93E12]">Studio</span>
              </span>
            </a>
            <span className="text-xs text-[#E2E1D8]/60">
              {PRIMARY_DOMAIN} · Editor para Reels, aulas e demonstrações
            </span>
          </div>

          <nav
            aria-label="Links do rodapé"
            className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-[#E2E1D8]/75"
          >
            <a href="#demonstracao" className="hover:text-white transition-colors whitespace-nowrap">
              Demonstração
            </a>
            <a href="#como-funciona" className="hover:text-white transition-colors whitespace-nowrap">
              Como funciona
            </a>
            <a href="#recursos" className="hover:text-white transition-colors whitespace-nowrap">
              Recursos
            </a>
            <a href="#projetos" className="hover:text-white transition-colors whitespace-nowrap">
              Projetos
            </a>
            <a href="#planos" className="hover:text-white transition-colors whitespace-nowrap">
              Planos
            </a>
            <a
              href={AGENCY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#D93E12] transition-colors whitespace-nowrap"
            >
              {AGENCY_NAME}
            </a>
          </nav>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[#E2E1D8]/60">
            <span>
              © {new Date().getFullYear()} CorteStudio · {AGENCY_NAME}
            </span>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                theme === 'light'
                  ? 'Ativar modo escuro no editor'
                  : 'Ativar modo claro no editor'
              }
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-[#E2E1D8] hover:border-[#D93E12] hover:text-white transition-colors cursor-pointer"
            >
              {theme === 'light' ? (
                <>
                  <Moon className="h-3.5 w-3.5 text-[#D93E12]" aria-hidden="true" />
                  <span>Editor escuro</span>
                </>
              ) : (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  <span>Editor claro</span>
                </>
              )}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};

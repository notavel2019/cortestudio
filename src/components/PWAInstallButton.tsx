import React, { useEffect, useState } from 'react';
import { Download, MonitorSmartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [guideTab, setGuideTab] = useState<'desktop' | 'mobile'>('desktop');

  useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuide]);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      const mobile = typeof window !== 'undefined' && window.innerWidth < 768;
      setGuideTab(mobile ? 'mobile' : 'desktop');
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 dark:border-[#2B3349] bg-white dark:bg-[#171C2A] px-4 py-2 text-sm font-semibold text-slate-800 dark:text-slate-100 shadow-xs transition-all hover:border-[#FF4F38]/60 hover:bg-slate-50 dark:hover:bg-[#1E2538] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
      >
        <MonitorSmartphone className="h-4 w-4 text-[#FF4F38]" aria-hidden="true" />
        <span>Instalar App</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-[#272F45] bg-white dark:bg-[#141925] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="install-guide-title"
                  className="font-display text-lg font-bold text-slate-900 dark:text-white"
                >
                  Instalar CorteStudio
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Funciona como aplicativo próprio no computador (Windows/Mac) e no celular, inclusive offline.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fechar guia de instalação"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1F2638] hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 dark:bg-[#0E121C] p-1">
              <button
                type="button"
                onClick={() => setGuideTab('desktop')}
                className={`min-h-[38px] rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  guideTab === 'desktop'
                    ? 'bg-white dark:bg-[#1E2538] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Computador (PC / Mac)
              </button>
              <button
                type="button"
                onClick={() => setGuideTab('mobile')}
                className={`min-h-[38px] rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  guideTab === 'mobile'
                    ? 'bg-white dark:bg-[#1E2538] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Celular (Android / iOS)
              </button>
            </div>

            {guideTab === 'desktop' ? (
              <ol className="mt-5 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex gap-3">
                  <span className="font-mono font-bold text-[#FF4F38]">1.</span>
                  <span>
                    Abra o link publicado no <strong>Google Chrome</strong> ou <strong>Microsoft Edge</strong>.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono font-bold text-[#FF4F38]">2.</span>
                  <span>
                    Clique no ícone de <strong>Instalar</strong> no lado direito da barra de endereço (ou no menu ⋮ → <strong>Instalar CorteStudio</strong>).
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono font-bold text-[#FF4F38]">3.</span>
                  <span>
                    O app abrirá em janela própria na área de trabalho com suporte a arrastar arquivos e atalhos de teclado.
                  </span>
                </li>
              </ol>
            ) : isIOS ? (
              <ol className="mt-5 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex gap-3">
                  <span className="font-mono font-bold text-[#FF4F38]">1.</span>
                  <span>
                    No Safari, toque no botão <strong>Compartilhar</strong> na barra inferior.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono font-bold text-[#FF4F38]">2.</span>
                  <span>
                    Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono font-bold text-[#FF4F38]">3.</span>
                  <span>
                    Confirme em <strong>Adicionar</strong> para abrir em tela cheia.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-5 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex gap-3">
                  <span className="font-mono font-bold text-[#FF4F38]">1.</span>
                  <span>
                    Abra este link no <strong>Google Chrome</strong> do seu Android.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono font-bold text-[#FF4F38]">2.</span>
                  <span>
                    Toque no menu de <strong>três pontinhos (⋮)</strong> no canto superior direito.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono font-bold text-[#FF4F38]">3.</span>
                  <span>
                    Selecione <strong>Adicionar à tela inicial</strong> ou <strong>Instalar aplicativo</strong>.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="studio-cta mt-6 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Entendi</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-2xl border border-amber-300 dark:border-amber-500/35 bg-amber-50 dark:bg-[#1E1A12] px-3.5 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200 shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
      <span>Modo offline ativo — edição local disponível</span>
    </div>
  );
};

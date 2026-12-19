import { importMedia, restoreMedia } from './editor/mediaStore';
import { useCallback, useEffect, useState } from 'react';
import { AccountTrialModal } from './components/AccountTrialModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ProjectsHome } from './components/ProjectsHome';
import { VideoEditor } from './components/VideoEditor';
import { createDemoProject, DEFAULT_FILTERS } from './editor/presets';
import {
  deleteProjectById,
  generateUid,
  loadProjects,
  upsertProject,
} from './editor/storage';
import { AspectRatio, VideoClip, VideoProject } from './editor/types';
import { useAuthTrial } from './hooks/useAuthTrial';
import { useStudioTheme } from './hooks/useTheme';

async function probeMediaFile(file: File): Promise<VideoClip | null> {
  if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) return null;
  let src: string;
  try {
    src = await importMedia(file);
  } catch {
    window.dispatchEvent(new Event('studio-save-error'));
    return null;
  }
  return new Promise((resolve) => {
    const isVideo = file.type.startsWith('video/');
    const isImage = file.type.startsWith('image/');
    if (!isVideo && !isImage) {
      resolve(null);
      return;
    }


    const cleanName = file.name.replace(/\.[^/.]+$/, '') || (isVideo ? 'Vídeo' : 'Foto');

    if (isImage) {
      resolve({
        id: generateUid('clip'),
        name: cleanName,
        kind: 'image',
        src,
        sourceDuration: 10,
        trimStart: 0,
        trimEnd: 4,
        speed: 1,
        volume: 100,
        muted: false,
        rotation: 0,
        flipH: false,
        scale: 1,
        fitMode: 'cover',
        kenBurns: 'zoom-in',
        filters: { ...DEFAULT_FILTERS },
        transitionOut: 'none',
        transitionDuration: 0.5,
      });
      return;
    }

    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) && video.duration > 0.4 ? video.duration : 6;
      const safeDur = Number(dur.toFixed(2));
      resolve({
        id: generateUid('clip'),
        name: cleanName,
        kind: 'video',
        src,
        sourceDuration: safeDur,
        trimStart: 0,
        trimEnd: safeDur,
        speed: 1,
        volume: 100,
        muted: false,
        rotation: 0,
        flipH: false,
        scale: 1,
        fitMode: 'cover',
        kenBurns: 'none',
        filters: { ...DEFAULT_FILTERS },
        transitionOut: 'none',
        transitionDuration: 0.5,
      });
    };
    video.onerror = () => resolve(null);
    video.src = src;
  });
}

function CorteStudioApp() {
  const { theme, toggleTheme } = useStudioTheme();
  const authTrial = useAuthTrial();
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [warning, setWarning] = useState('');
  useEffect(() => {
    let active = true;
    const warn = () => setWarning('Falha ao salvar neste navegador. Verifique o espaço disponível antes de continuar.');
    window.addEventListener('studio-save-error', warn);
    restoreMedia(loadProjects()).then(result => {
      if (!active) return;
      setProjects(result.projects);
      if (result.missing) setWarning('Há mídias indisponíveis. Reimporte os arquivos originais.');
      if (new URLSearchParams(window.location.search).get('autostart') === '1') {
        setActiveProjectId(result.projects[0]?.id ?? null);
      }
      setReady(true);
    }).catch(() => {
      if (active) setWarning('Não foi possível abrir as mídias locais. Recarregue a página para tentar novamente.');
    });
    return () => {
      active = false;
      window.removeEventListener('studio-save-error', warn);
    };
  }, []);

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountModalMode, setAccountModalMode] = useState<'auth' | 'upgrade' | 'account'>('auth');
  const [modalInitialPlan, setModalInitialPlan] = useState<'monthly' | 'annual'>('annual');

  // Register PWA service worker silently when available
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      import('virtual:pwa-register')
        .then(({ registerSW }) => {
          registerSW({ immediate: true });
        })
        .catch(() => {
          // Ignore in environments without virtual SW
        });
    }
  }, []);

  const ensureCanEdit = useCallback((): boolean => {
    if (authTrial.user && authTrial.trial && !authTrial.trial.hasAccess) {
      setAccountModalMode('upgrade');
      setModalInitialPlan('annual');
      setAccountModalOpen(true);
      return false;
    }
    return true;
  }, [authTrial.trial, authTrial.user]);

  const probeMediaFiles = useCallback(async (files: FileList): Promise<VideoClip[]> => {
    const results = await Promise.all(Array.from(files).map(probeMediaFile));
    return results.filter((c): c is VideoClip => c !== null);
  }, []);

  const handleSaveProject = useCallback((updated: VideoProject) => {
    setProjects((prev) => upsertProject(prev, updated));
  }, []);

  const handleCreateFromFiles = useCallback(
    async (files: FileList, aspectRatio: AspectRatio) => {
      if (!ensureCanEdit()) return;
      const clips = await probeMediaFiles(files);
      const id = generateUid('proj');
      const newProj: VideoProject = {
        id,
        name: clips[0]?.name ? `Edição — ${clips[0].name}` : `Projeto ${projects.length + 1}`,
        updatedAt: Date.now(),
        aspectRatio,
        backgroundColor: '#0B0C0E',
        clips,
        texts: [],
        stickers: [],
        audios: [],
      };
      setProjects((prev) => upsertProject(prev, newProj));
      setActiveProjectId(id);
    },
    [ensureCanEdit, probeMediaFiles, projects.length],
  );

  const handleCreateBlankProject = useCallback(
    (aspectRatio: AspectRatio) => {
      if (!ensureCanEdit()) return;
      const id = generateUid('proj');
      const newProj: VideoProject = {
        id,
        name: `Novo Vídeo ${projects.length + 1}`,
        updatedAt: Date.now(),
        aspectRatio,
        backgroundColor: '#0B0C0E',
        clips: [],
        texts: [],
        stickers: [],
        audios: [],
      };
      setProjects((prev) => upsertProject(prev, newProj));
      setActiveProjectId(id);
    },
    [ensureCanEdit, projects.length],
  );

  const handleOpenDemoProject = useCallback(() => {
    if (!ensureCanEdit()) return;
    const existing = projects.find((p) => p.id === 'demo-vlog-tarde');
    if (existing) {
      setActiveProjectId(existing.id);
      return;
    }
    const demo = createDemoProject();
    setProjects((prev) => upsertProject(prev, demo));
    setActiveProjectId(demo.id);
  }, [ensureCanEdit, projects]);

  const handleOpenProject = useCallback(
    (id: string) => {
      if (!ensureCanEdit()) return;
      setActiveProjectId(id);
    },
    [ensureCanEdit],
  );

  const handleDuplicateProject = useCallback(
    (id: string) => {
      const source = projects.find((p) => p.id === id);
      if (!source) return;
      const copy: VideoProject = {
        ...JSON.parse(JSON.stringify(source)),
        id: generateUid('proj'),
        name: `${source.name} (cópia)`,
        updatedAt: Date.now(),
      };
      setProjects((prev) => upsertProject(prev, copy));
    },
    [projects],
  );

  const handleDeleteProject = useCallback((id: string) => {
    setProjects((prev) => deleteProjectById(prev, id));
    setActiveProjectId((curr) => (curr === id ? null : curr));
  }, []);

  const openAuthModal = useCallback(() => {
    authTrial.clearAuthError();
    setAccountModalMode('auth');
    setAccountModalOpen(true);
  }, [authTrial]);

  const openAccountModal = useCallback(
    (plan?: 'monthly' | 'annual') => {
      authTrial.clearAuthError();
      if (plan) setModalInitialPlan(plan);
      setAccountModalMode(plan ? 'upgrade' : 'account');
      setAccountModalOpen(true);
    },
    [authTrial],
  );

  const activeProject = activeProjectId
    ? projects.find((p) => p.id === activeProjectId) ?? null
    : null;

  const editorAccountLabel = authTrial.user
    ? authTrial.trial?.status === 'trial_active'
      ? `${authTrial.trial.daysRemaining}d grátis`
      : authTrial.account?.plan === 'annual'
        ? 'Anual'
        : authTrial.account?.plan === 'monthly'
          ? 'Mensal'
          : 'Conta'
    : '7 dias grátis';

  if (!ready) return <p role="status" className="p-6">{warning || 'Abrindo projetos locais…'}</p>;
  return (
    <>
      {warning && <div role="alert" className="fixed top-2 left-1/2 -translate-x-1/2 z-[9999] rounded-lg bg-amber-100 text-amber-950 shadow-lg p-3">
        {warning} <button className="underline" onClick={() => setWarning('')}>Fechar</button>
      </div>}
      {activeProject ? (
        <VideoEditor
          key={activeProject.id}
          initialProject={activeProject}
          theme={theme}
          onToggleTheme={toggleTheme}
          accountLabel={editorAccountLabel}
          onOpenAccount={() => (authTrial.user ? openAccountModal() : openAuthModal())}
          onSaveProject={handleSaveProject}
          onBackToProjects={() => setActiveProjectId(null)}
          onProbeMediaFiles={probeMediaFiles}
        />
      ) : (
        <ProjectsHome
          projects={projects}
          theme={theme}
          onToggleTheme={toggleTheme}
          userEmail={authTrial.user?.email ?? null}
          account={authTrial.account}
          trial={authTrial.trial}
          onOpenAuthModal={openAuthModal}
          onOpenAccountModal={openAccountModal}
          onOpenProject={handleOpenProject}
          onCreateFromFiles={handleCreateFromFiles}
          onCreateBlankProject={handleCreateBlankProject}
          onOpenDemoProject={handleOpenDemoProject}
          onDuplicateProject={handleDuplicateProject}
          onDeleteProject={handleDeleteProject}
        />
      )}

      <AccountTrialModal
        open={accountModalOpen}
        mode={accountModalMode}
        initialPlan={modalInitialPlan}
        userEmail={authTrial.user?.email ?? null}
        account={authTrial.account}
        trial={authTrial.trial}
        signingIn={authTrial.signingIn}
        updatingPlan={authTrial.updatingPlan}
        authError={authTrial.authError}
        onClose={() => setAccountModalOpen(false)}
        onSignInGoogle={authTrial.signInWithGoogle}
        onSignOut={authTrial.signOutUser}
        onSelectPlan={authTrial.selectPaidPlan}
        onContinueDemo={!activeProject ? handleOpenDemoProject : undefined}
      />

      <OfflineIndicator />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CorteStudioApp />
    </ErrorBoundary>
  );
}

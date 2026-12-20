import { prepareVideoImport, UnsupportedVideo } from './editor/videoDuration';
import { importMedia, restoreMedia, prepareForEditing } from './editor/mediaStore';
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
  const isVideo = file.type.startsWith('video/');
  let seconds: number | null = null;
  if (isVideo) ({file,duration:seconds} = await prepareVideoImport(file));
  if (isVideo && !seconds) return null;
  let src: string;
  try {
    src = await importMedia(file);
    if (isVideo) src = await prepareForEditing(src);
  } catch {
    window.dispatchEvent(new Event('studio-save-error'));
    return null;
  }
  const cleanName = file.name.replace(/\.[^/.]+$/, '') || (isVideo ? 'Vídeo' : 'Foto');
  if (!seconds) {
    return {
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
    };
  }
  return {
    id: generateUid('clip'),
    name: cleanName,
    kind: 'video',
    src,
    sourceDuration: seconds,
    trimStart: 0,
    trimEnd: seconds,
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
  };
}

function CorteStudioApp() {
  const { theme, toggleTheme } = useStudioTheme();
  const authTrial = useAuthTrial();
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [hevcProgress,setHevcProgress] = useState<number | null>(null);
  const [editProgress, setEditProgress] = useState<number | null>(null);
  useEffect(() => {
    const update = (event: Event) => setEditProgress((event as CustomEvent<number | null>).detail);
    const convert = (event: Event) => setHevcProgress((event as CustomEvent<number | null>).detail);
    window.addEventListener('studio-hevc-progress',convert);
    window.addEventListener('studio-video-progress', update);
    return () => {
      window.removeEventListener('studio-video-progress', update);
      window.removeEventListener('studio-hevc-progress',convert);
    };
  }, []);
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
    const issues: string[] = [];
    const results = await Promise.all(Array.from(files).map(async file => {
      try { return await probeMediaFile(file); }
      catch (error) {
        if (error instanceof UnsupportedVideo) issues.push(file.name + ' — ' + error.message);
        return null;
      }
    }));
    const failed = Array.from(files).filter((_,i)=>!results[i]);
    if (issues.length) setWarning(issues.join(" "));
    else if (failed.length) setWarning('Não foi possível importar ' + failed.map(f=>f.name).join(', ') +
      '. Confira o formato do arquivo e o espaço disponível neste navegador.');
    return results.filter((c): c is VideoClip => c !== null);
  }, []);

  const handleSaveProject = useCallback((updated: VideoProject) => {
    setProjects((prev) => upsertProject(prev, updated));
  }, []);

  const handleCreateFromFiles = useCallback(
    async (files: FileList, aspectRatio: AspectRatio) => {
      if (!ensureCanEdit()) return;
      const clips = await probeMediaFiles(files);
      if (!clips.length) return;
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

  // Only prepare the project being opened. Split clips share one indexed URL.
  const [openedId,setOpenedId] = useState<string|null>(null);
  useEffect(()=>{
    let live=true;
    const project=projects.find(p=>p.id===activeProjectId);
    if (!project || openedId===activeProjectId) {
      if (!project) setOpenedId(null);
      return;
    }
    const prepare = async () => {
      const urls=new Map<string,string>();
      for (const clip of project.clips) {
        if (!live) return;
        if (clip.kind==='video' && !urls.has(clip.src)) urls.set(clip.src,await prepareForEditing(clip.src));
      }
      if (!live) return;
      setProjects(prev=>prev.map(p=>p.id===project.id ? {...p,clips:p.clips.map(c=>({...c,src:urls.get(c.src) ?? c.src}))} : p));
      setOpenedId(project.id);
    };
    void prepare();
    return ()=>{live=false;};
  },[activeProjectId,openedId,projects]);

  const editorAccountLabel = authTrial.user
    ? authTrial.trial?.status === 'trial_active'
      ? `${authTrial.trial.daysRemaining}d grátis`
      : authTrial.account?.plan === 'annual'
        ? 'Anual'
        : authTrial.account?.plan === 'monthly'
          ? 'Mensal'
          : 'Conta'
    : '7 dias grátis';

  if (activeProject && activeProject.id!==openedId) return <p role="status" className="p-6 dark:text-white dark:bg-slate-950 min-h-dvh">Preparando vídeo para edição… {editProgress !== null && editProgress + '%'}</p>;
  if (!ready) return <p role="status" className="p-6">{warning || 'Abrindo projetos locais…'}</p>;
  return (
    <>
      {(hevcProgress ?? editProgress) !== null && <div className="fixed inset-0 z-[10000] grid place-items-center bg-black/70">
        <div role="status" className="rounded-2xl bg-slate-900 text-white p-6">
          {hevcProgress !== null ? 'Convertendo HEVC para H.264' : 'Preparando vídeo para edição'}… {hevcProgress ?? editProgress}%
          <progress className="block w-full mt-3 accent-teal-400" value={hevcProgress ?? editProgress ?? 0} max={100} />
          <p className="text-sm mt-2">Mantenha a aba aberta. O original será preservado.</p>
          {hevcProgress !== null && <>
            <p className="text-sm mt-1">Cópia local de até 720p. Pode levar alguns minutos.</p>
            <button type="button" className="mt-4 underline" onClick={()=>window.dispatchEvent(new Event('studio-hevc-cancel'))}>Cancelar conversão</button>
          </>}
        </div>
      </div>}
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

import React, { useState, useEffect } from 'react';
import { Play, Square, Wand2, Activity, Cpu, Sliders, Pause, Music, RotateCcw } from 'lucide-react';
import { audioEngine } from './services/audioEngine';
import { generateAudioFromText } from './services/textToAudioService';
import { createGeneratedAudioTrack } from './lib/createGeneratedAudioTrack';
import { loadSong, saveSong, exportSongToJson, importSongFromJson } from './services/storageService';
import { useUndoRedo } from './hooks/useUndoRedo';
import { useElementSize } from './hooks/useElementSize';
import { useMediaQuery } from './hooks/useMediaQuery';
import { useWindowLayout } from './hooks/useWindowLayout';
import { isErr } from './lib/result';
import type { PanelId } from './lib/windowLayout';
import {
  addTrack as addTrackMutation,
  removeTrack as removeTrackMutation,
  duplicateTrack as duplicateTrackMutation,
  moveTrack as moveTrackMutation,
  setTrackMuted as setTrackMutedMutation,
  setTrackSolo as setTrackSoloMutation,
  setTrackVolume as setTrackVolumeMutation,
  setTrackPan as setTrackPanMutation,
  updateTrackParam as updateTrackParamMutation,
  setTrackWaveform as setTrackWaveformMutation,
  toggleStep as toggleStepMutation,
  setBpm as setBpmMutation,
  setStepsPerPattern as setStepsPerPatternMutation,
  setSwing as setSwingMutation,
  createEmptySynthTrack,
  assignDrumPadClip,
  clearDrumPad,
  toggleDrumPadMuted,
} from './lib/songMutations';
import { SongData, Track, PlayState, createEmptyDrumPads, type StepsPerPattern } from './types';
import {
  MUSICGEN_MODEL_VERSIONS,
  type MusicGenModelVersion,
  MUSICGEN_MODEL_VERSION_DEFAULT,
  GENERATE_AUDIO_DURATION_DEFAULT,
  GENERATE_AUDIO_DURATION_MIN,
  GENERATE_AUDIO_DURATION_MAX,
} from './schemas/generateAudioSchema';
import { Visualizer } from './components/Visualizer';
import { AudioSampler } from './components/AudioSampler';
import { LoopLibrary, type MusicLoop } from './components/LoopLibrary';
import { DrumPadGrid } from './components/DrumPadGrid';
import { HFGenerator } from './components/HFGenerator';
import { SequencerPanel } from './components/SequencerPanel';
import { SynthPanel } from './components/SynthPanel';
import { WorkspaceCanvas } from './components/WorkspaceCanvas';

function nextTrackId(): string {
  return 't' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
}

function nextLoopId(): string {
  return 'loop_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
}

/** Default steps per pattern and swing for new songs. */
const DEFAULT_STEPS_PER_PATTERN = 16 as const;
const DEFAULT_SWING = 0;

// Default initial state - tracks start with no notes so nothing plays automatically on startup
const INITIAL_SONG: SongData = {
  title: "INIT_SEQUENCE_01",
  bpm: 128,
  stepsPerPattern: DEFAULT_STEPS_PER_PATTERN,
  swing: DEFAULT_SWING,
  drumPads: createEmptyDrumPads(),
  tracks: [
    {
      id: "t1",
      name: "LEAD",
      type: "synth",
      notes: [],
      params: { waveform: "sawtooth", attack: 0.01, decay: 0.1, sustain: 0.5, release: 0.2, filterCutoff: 2000, filterRes: 1, gain: 0.4 },
      muted: false,
      solo: false,
      volume: 1,
      pan: 0,
    },
    {
      id: "t2",
      name: "BASS",
      type: "bass",
      notes: [],
      params: { waveform: "square", attack: 0.01, decay: 0.2, sustain: 0.8, release: 0.1, filterCutoff: 400, filterRes: 5, gain: 0.6 },
      muted: false,
      solo: false,
      volume: 1,
      pan: 0,
    },
    {
      id: "t3",
      name: "KICK",
      type: "drums",
      notes: [],
      params: { waveform: "sine", attack: 0, decay: 0.1, sustain: 0, release: 0, filterCutoff: 1000, filterRes: 0, gain: 1 },
      muted: false,
      solo: false,
      volume: 1,
      pan: 0,
    },
  ],
};

const App: React.FC = () => {
  const { state: song, setState: setSong, undo, redo, canUndo, canRedo } = useUndoRedo<SongData>(INITIAL_SONG);
  const [playState, setPlayState] = useState<PlayState>(PlayState.STOPPED);
  const [currentStep, setCurrentStep] = useState<number>(-1);
  const [cancelStep, setCancelStep] = useState<number>(0);
  const [selectedStep, setSelectedStep] = useState<number>(0);
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [selectedTrackId, setSelectedTrackId] = useState<string>(INITIAL_SONG.tracks[0].id);
  const [initialized, setInitialized] = useState(false);
  const [masterVolume, setMasterVolume] = useState(() => audioEngine.getMasterVolume());
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [draggedTrackId, setDraggedTrackId] = useState<string | null>(null);
  const [dropTargetTrackId, setDropTargetTrackId] = useState<string | null>(null);
  const [loops, setLoops] = useState<MusicLoop[]>(() => {
    try {
      const saved = localStorage.getItem('daw_music_loops');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [draggedLoop, setDraggedLoop] = useState<MusicLoop | null>(null);
  const [modelVersion, setModelVersion] = useState<MusicGenModelVersion>(MUSICGEN_MODEL_VERSION_DEFAULT);
  const [generationDuration, setGenerationDuration] = useState<number>(GENERATE_AUDIO_DURATION_DEFAULT);
  const [samplerPreload, setSamplerPreload] = useState<{ url: string; name: string } | null>(null);

  const [canvasRef, canvasSize] = useElementSize<HTMLDivElement>();
  const isDesktopLayout = useMediaQuery('(min-width: 1024px)');
  const {
    layout: windowLayout,
    order: windowOrder,
    focusPanel,
    movePanel,
    resizePanel,
    toggleCollapsed,
    toggleMaximized,
    resetLayout,
  } = useWindowLayout(canvasSize);

  useEffect(() => {
    audioEngine.setSongData(song);
  }, [song]);

  useEffect(() => {
    audioEngine.setMasterVolume(masterVolume);
  }, [masterVolume]);

  useEffect(() => {
    audioEngine.setMetronomeEnabled(metronomeOn);
  }, [metronomeOn]);

  useEffect(() => {
    try {
      localStorage.setItem('daw_music_loops', JSON.stringify(loops));
    } catch (e) {
      console.error('Failed to save loops to localStorage:', e);
    }
  }, [loops]);

  // Handle Playback Loop Visualization
  useEffect(() => {
    audioEngine.setOnStepCallback((step) => {
      setCurrentStep(step);
    });
  }, []);

  const handleInit = async () => {
    await audioEngine.init();
    setInitialized(true);
  };

  const handlePlay = async () => {
    if (!initialized) await handleInit();
    await audioEngine.start();
    setPlayState(PlayState.PLAYING);
  };

  const handlePause = async () => {
    if (!initialized) return;
    await audioEngine.pause();
    setPlayState(PlayState.PAUSED);
  };

  const handleStop = () => {
    if (!initialized) return;
    audioEngine.stop();
    setPlayState(PlayState.STOPPED);
    // Update cancel mark to the position saved by the engine (or 0 after double-stop)
    setCancelStep(audioEngine.getCancelStep());
    // currentStep is updated via onStepCallback; no manual override needed
  };

  const handleGenerate = async (): Promise<void> => {
    if (!prompt.trim()) return;
    setIsGenerating(true);
    handleStop();
    audioEngine.resetToStart();
    setCancelStep(0);

    const result = await generateAudioFromText(prompt, generationDuration, modelVersion);
    if (isErr(result)) {
      alert(`Generate audio failed: ${result.error.message}`);
      setIsGenerating(false);
      return;
    }

    const newLoop: MusicLoop = {
      id: nextLoopId(),
      name: `Loop ${loops.length + 1}`,
      url: result.value.url,
      duration: generationDuration,
      prompt: prompt.trim(),
      createdAt: Date.now(),
    };
    setLoops(prev => [...prev, newLoop]);
    setSamplerPreload({ url: result.value.url, name: newLoop.name });
    setPrompt('');
    setIsGenerating(false);
  };

  const handleAudioSamplerLoaded = (audioUrl: string, name: string, trimStart?: number, trimEnd?: number) => {
    // Create a new loop from the sampled audio and add it to the library
    const newLoop: MusicLoop = {
      id: nextLoopId(),
      name: name || 'Sample',
      url: audioUrl,
      duration: trimEnd !== undefined && trimStart !== undefined ? trimEnd - trimStart : 8,
      prompt: 'Uploaded/recorded audio sample',
      createdAt: Date.now(),
      trimStart,
      trimEnd,
    };
    setLoops(prev => [...prev, newLoop]);
  };

  const handleDeleteLoop = (loopId: string) => {
    setLoops(prev => prev.filter(l => l.id !== loopId));
  };

  const handleLoopDragStart = (loop: MusicLoop) => {
    setDraggedLoop(loop);
  };

  const handleLoopDrop = (e: React.DragEvent, trackId: string) => {
    e.preventDefault();
    e.stopPropagation();
    
    try {
      const data = e.dataTransfer.getData('application/json');
      const loop: MusicLoop = JSON.parse(data);
      
      // Create a new audio track from the dropped loop
      const newTrack = createGeneratedAudioTrack(loop.url, {
        id: nextTrackId(),
        name: loop.name,
      });
      
      // Add trim information if provided in the loop
      if (loop.trimStart !== undefined) {
        newTrack.audioTrimStart = loop.trimStart;
      }
      if (loop.trimEnd !== undefined) {
        newTrack.audioTrimEnd = loop.trimEnd;
      }
      
      // Replace the target track with the new audio track
      const trackIndex = song.tracks.findIndex(t => t.id === trackId);
      if (trackIndex === -1) {
        console.error('Track not found for drop operation:', trackId);
        return;
      }
      
      const newTracks = [...song.tracks];
      newTracks[trackIndex] = newTrack;
      setSong(prev => ({ ...prev, tracks: newTracks }));
      setSelectedTrackId(newTrack.id);
    } catch (err) {
      console.error('Failed to handle loop drop:', err);
    }

    setDraggedLoop(null);
  };

  const handleLoopDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDrumPadAssign = (index: number, loop: MusicLoop) => {
    const next = assignDrumPadClip(song, index, {
      name: loop.name,
      url: loop.url,
      trimStart: loop.trimStart,
      trimEnd: loop.trimEnd,
    });
    if (next) setSong(() => next);
  };

  const handleDrumPadClear = (index: number) => {
    const next = clearDrumPad(song, index);
    if (next) setSong(() => next);
  };

  const handleDrumPadToggleMute = (index: number) => {
    const next = toggleDrumPadMuted(song, index);
    if (next) setSong(() => next);
  };

  const handleDrumPadTrigger = async (index: number) => {
    if (!initialized) await handleInit();
    audioEngine.triggerDrumPad(index);
  };

  const updateTrackParam = (trackId: string, param: keyof Track['params'], value: number) => {
    const next = updateTrackParamMutation(song, trackId, param, value);
    if (!next) return;
    setSong(() => next);
    const trackIndex = song.tracks.findIndex((t) => t.id === trackId);
    if (trackIndex !== -1) audioEngine.updateTrackParams(trackIndex, next.tracks[trackIndex].params);
  };

  const handleStepToggle = (trackId: string, step: number) => {
    const next = toggleStepMutation(song, trackId, step);
    if (next) setSong(() => next);
  };

  const setTrackMuted = (trackId: string, muted: boolean) => {
    const next = setTrackMutedMutation(song, trackId, muted);
    if (next) setSong(() => next);
  };

  const setTrackSolo = (trackId: string, solo: boolean) => {
    const next = setTrackSoloMutation(song, trackId, solo);
    if (next) setSong(() => next);
  };

  const setTrackVolume = (trackId: string, volume: number) => {
    const next = setTrackVolumeMutation(song, trackId, volume);
    if (next) setSong(() => next);
  };

  const setTrackPan = (trackId: string, pan: number) => {
    const next = setTrackPanMutation(song, trackId, pan);
    if (next) setSong(() => next);
  };

  const setBpm = (bpm: number) => {
    setSong((prev) => setBpmMutation(prev, bpm));
  };

  const setStepsPerPattern = (steps: StepsPerPattern) => {
    setSong((prev) => setStepsPerPatternMutation(prev, steps));
  };

  const setSwing = (swing: number) => {
    setSong((prev) => setSwingMutation(prev, swing));
  };

  const setWaveform = (type: Track['params']['waveform']) => {
    if (!selectedTrack) return;
    const next = setTrackWaveformMutation(song, selectedTrack.id, type);
    if (!next) return;
    setSong(() => next);
    const trackIndex = next.tracks.findIndex((t) => t.id === selectedTrack.id);
    if (trackIndex !== -1) audioEngine.updateTrackParams(trackIndex, next.tracks[trackIndex].params);
  };

  const addTrack = () => {
    const newTrack = createEmptySynthTrack(nextTrackId(), 'NEW');
    setSong((prev) => addTrackMutation(prev, newTrack));
    setSelectedTrackId(newTrack.id);
  };

  const removeTrack = (trackId: string) => {
    const next = removeTrackMutation(song, trackId);
    if (!next) return;
    setSong(() => next);
    if (selectedTrackId === trackId) setSelectedTrackId(next.tracks[0].id);
  };

  const duplicateTrack = (trackId: string) => {
    const newId = nextTrackId();
    const next = duplicateTrackMutation(song, trackId, newId, ' COPY');
    if (!next) return;
    setSong(() => next);
    setSelectedTrackId(newId);
  };

  const moveTrack = (trackId: string, direction: 'up' | 'down') => {
    const next = moveTrackMutation(song, trackId, direction);
    if (next) setSong(() => next);
  };

  const handleDragStart = (e: React.DragEvent, trackId: string) => {
    setDraggedTrackId(trackId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, trackId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (draggedTrackId && draggedTrackId !== trackId) {
      setDropTargetTrackId(trackId);
    }
  };

  const handleDragLeave = () => {
    setDropTargetTrackId(null);
  };

  const handleDrop = (e: React.DragEvent, targetTrackId: string) => {
    e.preventDefault();
    
    // Check if this is a loop drop by trying to get loop data
    try {
      const loopData = e.dataTransfer.getData('application/json');
      if (loopData) {
        const loop: MusicLoop = JSON.parse(loopData);
        // If it has loop properties, treat it as a loop drop
        if (loop.url && loop.name) {
          handleLoopDrop(e, targetTrackId);
          return;
        }
      }
    } catch {
      // Not a loop drop, continue with track reordering
    }
    
    // Handle track reordering
    if (!draggedTrackId || draggedTrackId === targetTrackId) {
      setDraggedTrackId(null);
      setDropTargetTrackId(null);
      return;
    }

    const draggedIndex = song.tracks.findIndex(t => t.id === draggedTrackId);
    const targetIndex = song.tracks.findIndex(t => t.id === targetTrackId);
    
    if (draggedIndex === -1 || targetIndex === -1) {
      setDraggedTrackId(null);
      setDropTargetTrackId(null);
      return;
    }

    const newTracks = [...song.tracks];
    const [draggedTrack] = newTracks.splice(draggedIndex, 1);
    newTracks.splice(targetIndex, 0, draggedTrack);
    
    setSong(prev => ({ ...prev, tracks: newTracks }));
    setDraggedTrackId(null);
    setDropTargetTrackId(null);
  };

  const handleDragEnd = () => {
    setDraggedTrackId(null);
    setDropTargetTrackId(null);
  };

  const handleSave = () => {
    const result = saveSong(song);
    if (isErr(result)) alert(result.error.message);
    else alert('Saved.');
  };

  const handleLoad = () => {
    handleStop();
    audioEngine.resetToStart();
    setCancelStep(0);
    const result = loadSong();
    if (isErr(result)) alert(result.error.message);
    else setSong(result.value);
  };

  const handleExport = () => {
    const blob = new Blob([exportSongToJson(song)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (song.title || 'doom-daw') + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const handleImport = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = () => {
      const file = (input.files ?? [])[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = reader.result as string;
        const result = importSongFromJson(text);
        if (isErr(result)) alert(result.error.message);
        else {
          handleStop();
          audioEngine.resetToStart();
          setCancelStep(0);
          setSong(result.value);
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (playState === PlayState.PLAYING) void handlePause();
        else void handlePlay();
      }
      if (e.code === 'KeyS') {
        e.preventDefault();
        handleStop();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playState]);

  const handleTriggerNote = async () => {
    if (!selectedTrack) return;
    if (!initialized) await handleInit();

    // Find if there is a note defined at the selected step
    const noteAtStep = selectedTrack.notes.find(n => 
        selectedStep >= n.startStep && selectedStep < (n.startStep + n.durationSteps)
    );
    
    let noteToPlay = 'C4';
    // Defaults based on type
    if (selectedTrack.type === 'bass') noteToPlay = 'C2';
    if (selectedTrack.type === 'drums') noteToPlay = 'kick';
    
    // Override with actual note if exists
    if (noteAtStep) {
        noteToPlay = noteAtStep.note;
    }
    
    audioEngine.triggerNote(selectedTrack, noteToPlay);
  };

  const selectedTrack = song.tracks.find(t => t.id === selectedTrackId);

  if (!initialized) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center relative overflow-hidden z-10 p-4">
        <div className="cyber-panel p-8 md:p-12 text-center max-w-2xl w-full relative overflow-hidden group cursor-pointer" onClick={handleInit} data-testid="splash-panel">
          <div className="absolute top-0 left-0 w-full h-1 bg-[#39ff14] opacity-50"></div>
          <div className="absolute bottom-0 right-0 w-full h-1 bg-[#39ff14] opacity-50"></div>
          
          <h1 
            className="text-6xl md:text-8xl font-bold font-mono neon-text-green tracking-tighter mb-4 glitch" 
            data-text="DOOM DAW"
          >
            DOOM DAW
          </h1>
          <p className="text-xl md:text-2xl text-[#b026ff] neon-text-purple tracking-[0.5em] mb-12">IRKEN AUDIO LABS</p>
          
          <div className="relative inline-block">
             <div className="absolute inset-0 bg-[#39ff14] blur-xl opacity-20 group-hover:opacity-40 transition-opacity"></div>
             <button type="button" className="relative bg-black border-2 border-[#39ff14] text-[#39ff14] px-10 py-4 uppercase tracking-widest text-lg hover:bg-[#39ff14] hover:text-black transition-all duration-200 font-bold clip-slant-left" data-testid="init-button">
                [ Initialize System ]
             </button>
          </div>
          
          <div className="mt-8 text-xs text-gray-500 font-mono">
             v9.4.2 // NEURAL LINK: STANDBY // TOUCH TO START
          </div>
        </div>
      </div>
    );
  }

  const workspacePanels: Record<PanelId, React.ReactNode> = {
    visualizer: <Visualizer />,
    sequencer: (
      <SequencerPanel
        song={song}
        currentStep={currentStep}
        selectedStep={selectedStep}
        cancelStep={cancelStep}
        selectedTrackId={selectedTrackId}
        draggedTrackId={draggedTrackId}
        dropTargetTrackId={dropTargetTrackId}
        onSetStepsPerPattern={setStepsPerPattern}
        onSetSwing={setSwing}
        onAddTrack={addTrack}
        onSelectTrack={setSelectedTrackId}
        onStepSelect={setSelectedStep}
        onStepToggle={handleStepToggle}
        onMoveTrack={moveTrack}
        onDuplicateTrack={duplicateTrack}
        onRemoveTrack={removeTrack}
        onToggleMute={setTrackMuted}
        onToggleSolo={setTrackSolo}
        onTrackDragStart={handleDragStart}
        onTrackDragOver={handleDragOver}
        onTrackDragLeave={handleDragLeave}
        onTrackDrop={handleDrop}
        onTrackDragEnd={handleDragEnd}
      />
    ),
    drumpads: (
      <DrumPadGrid
        drumPads={song.drumPads}
        stepsPerPattern={song.stepsPerPattern}
        bpm={song.bpm}
        currentStep={currentStep}
        isPlaying={playState === PlayState.PLAYING}
        onAssignLoop={handleDrumPadAssign}
        onClearPad={handleDrumPadClear}
        onToggleMute={handleDrumPadToggleMute}
        onTriggerPad={handleDrumPadTrigger}
      />
    ),
    sampler: <AudioSampler onAudioLoaded={handleAudioSamplerLoaded} preloadedAudio={samplerPreload} />,
    synth: (
      <SynthPanel
        track={selectedTrack}
        onAudition={() => void handleTriggerNote()}
        onVolumeChange={(value) => {
          if (selectedTrack) setTrackVolume(selectedTrack.id, value);
        }}
        onPanChange={(value) => {
          if (selectedTrack) setTrackPan(selectedTrack.id, value);
        }}
        onParamChange={(param, value) => {
          if (selectedTrack) updateTrackParam(selectedTrack.id, param, value);
        }}
        onWaveformChange={setWaveform}
      />
    ),
    loops: (
      <LoopLibrary loops={loops} onDeleteLoop={handleDeleteLoop} onDragStart={handleLoopDragStart} />
    ),
    hf: <HFGenerator />,
  };

  return (
    <div className="min-h-screen lg:flex lg:h-screen lg:flex-col lg:overflow-hidden p-3 md:p-4 relative z-10">

      {/* Command deck — pinned chrome so prompt + transport stay reachable while windows move */}
      <div className="w-full max-w-[1600px] mx-auto mb-3 flex shrink-0 flex-col items-stretch gap-3 md:flex-row">
        <div className="cyber-panel flex-1 flex flex-col p-1">
            <div className="flex items-center justify-between px-2 py-1 bg-[#39ff14]/10 mb-1">
                <label className="text-[10px] text-[#39ff14] font-bold tracking-widest flex items-center gap-2">
                    <Cpu size={12} /> /// COMMAND_INPUT
                </label>
                <div className="flex gap-1">
                    <div className="w-2 h-2 bg-[#ff0055] rounded-full animate-pulse"></div>
                    <div className="w-2 h-2 bg-[#39ff14] rounded-full"></div>
                </div>
            </div>

            <div className="flex gap-2 p-2">
                <input
                    type="text"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Describe the music (e.g. 'Dark cyberpunk bassline, 128 BPM')"
                    className="bg-black/50 border border-gray-800 flex-1 min-w-0 text-lg font-mono text-[#39ff14] placeholder-gray-700 px-4 py-2 focus:border-[#39ff14] focus:outline-none transition-colors"
                    onKeyDown={(e) => e.key === 'Enter' && handleGenerate()}
                    data-testid="generate-prompt-input"
                />
                <button
                    onClick={handleGenerate}
                    disabled={isGenerating}
                    className="bg-[#39ff14] text-black font-bold px-6 py-2 hover:bg-[#b026ff] hover:text-white transition-all duration-200 uppercase disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 clip-slant-right shadow-[0_0_15px_rgba(57,255,20,0.4)] hover:shadow-[0_0_20px_rgba(176,38,255,0.6)]"
                >
                    {isGenerating ? <Activity className="animate-spin" /> : <Wand2 size={18} />}
                    {isGenerating ? "PROCESSING..." : "GENERATE"}
                </button>
            </div>

            {/* Audio backend configuration controls */}
            <div className="flex items-center gap-4 px-2 pb-2 flex-wrap">
                <div className="flex items-center gap-2">
                    <label className="text-[9px] text-gray-500 tracking-widest uppercase flex items-center gap-1">
                        <Sliders size={10} /> MODEL
                    </label>
                    <select
                        value={modelVersion}
                        onChange={(e) => setModelVersion(e.target.value as MusicGenModelVersion)}
                        disabled={isGenerating}
                        className="bg-black border border-gray-700 text-[#b026ff] text-[10px] font-mono px-2 py-1 focus:border-[#b026ff] focus:outline-none disabled:opacity-50 cursor-pointer"
                        aria-label="MusicGen model version"
                    >
                        {MUSICGEN_MODEL_VERSIONS.map((v) => (
                            <option key={v} value={v}>{v}</option>
                        ))}
                    </select>
                </div>
                <div className="flex items-center gap-2">
                    <label className="text-[9px] text-gray-500 tracking-widest uppercase">
                        DUR
                    </label>
                    <input
                        type="range"
                        min={GENERATE_AUDIO_DURATION_MIN}
                        max={GENERATE_AUDIO_DURATION_MAX}
                        value={generationDuration}
                        onChange={(e) => setGenerationDuration(Number(e.target.value))}
                        disabled={isGenerating}
                        className="w-20 h-1 accent-[#b026ff] disabled:opacity-50"
                        aria-label="Generation duration in seconds"
                    />
                    <span className="text-[10px] text-[#b026ff] font-mono w-6 text-right">{generationDuration}s</span>
                </div>
            </div>
        </div>

        <div className="cyber-panel flex flex-wrap items-center gap-x-4 gap-y-3 p-3 px-5 min-w-[320px] justify-between bg-black/80">
            <div className="flex items-center gap-3">
                <div className="text-center">
                    <div className="text-[10px] text-[#b026ff] tracking-widest mb-1">BPM</div>
                    <input
                        type="number"
                        min={1}
                        max={999}
                        value={song.bpm}
                        onChange={(e) => setBpm(Number(e.target.value))}
                        className="w-14 bg-black border border-[#b026ff] text-[#b026ff] text-xl font-bold font-mono text-center focus:outline-none focus:ring-1 focus:ring-[#b026ff]"
                        aria-label="Beats per minute"
                    />
                </div>
                <div className="flex flex-col items-center">
                    <div className="text-[9px] text-gray-500 mb-0.5">MASTER</div>
                    <input
                        type="range"
                        min={0}
                        max={100}
                        value={masterVolume * 100}
                        onChange={(e) => setMasterVolume(Number(e.target.value) / 100)}
                        className="w-16 h-2 accent-[#39ff14]"
                        aria-label="Master volume"
                    />
                </div>
                <label className="flex items-center gap-1.5 cursor-pointer" title="Metronome">
                    <Music size={14} className="text-gray-500" />
                    <input
                        type="checkbox"
                        checked={metronomeOn}
                        onChange={(e) => setMetronomeOn(e.target.checked)}
                        className="accent-[#b026ff]"
                    />
                    <span className="text-[9px] text-gray-500">CLICK</span>
                </label>
            </div>
            <div className="h-10 w-[1px] bg-gray-700"></div>
            <div className="flex gap-2">
                 {/* Stop Button */}
                <button
                    onClick={handleStop}
                    className="w-12 h-12 flex items-center justify-center border-2 border-[#ff0055] text-[#ff0055] bg-black hover:bg-[#ff0055] hover:text-black transition-all duration-150 group"
                    title="STOP"
                >
                    <Square fill="currentColor" size={16} />
                </button>

                 {/* Play Button */}
                <button
                    onClick={handlePlay}
                    className={`w-12 h-12 flex items-center justify-center border-2 transition-all duration-150 ${playState === PlayState.PLAYING ? 'border-[#39ff14] bg-[#39ff14] text-black shadow-[0_0_15px_#39ff14]' : 'border-[#39ff14] text-[#39ff14] hover:bg-[#39ff14] hover:text-black'}`}
                    title="PLAY"
                >
                    <Play fill="currentColor" size={16} className="ml-1" />
                </button>

                 {/* Pause Button */}
                <button
                    onClick={handlePause}
                    className={`w-12 h-12 flex items-center justify-center border-2 transition-all duration-150 ${playState === PlayState.PAUSED ? 'border-[#b026ff] bg-[#b026ff] text-black shadow-[0_0_15px_#b026ff]' : 'border-[#b026ff] text-[#b026ff] hover:bg-[#b026ff] hover:text-black'}`}
                    title="PAUSE"
                >
                    <Pause fill="currentColor" size={16} />
                </button>
            </div>
            <div className="flex flex-wrap items-center gap-1 text-[10px]">
                <button onClick={undo} disabled={!canUndo} className="px-2 py-1 border border-gray-600 text-gray-400 hover:border-[#39ff14] hover:text-[#39ff14] disabled:opacity-40 disabled:cursor-not-allowed" title="Undo">UNDO</button>
                <button onClick={redo} disabled={!canRedo} className="px-2 py-1 border border-gray-600 text-gray-400 hover:border-[#39ff14] hover:text-[#39ff14] disabled:opacity-40 disabled:cursor-not-allowed" title="Redo">REDO</button>
                <span className="w-px h-4 bg-gray-600 mx-1" />
                <button onClick={handleSave} className="px-2 py-1 border border-gray-600 text-gray-400 hover:border-[#39ff14] hover:text-[#39ff14]" title="Save to browser">SAVE</button>
                <button onClick={handleLoad} className="px-2 py-1 border border-gray-600 text-gray-400 hover:border-[#39ff14] hover:text-[#39ff14]" title="Load from browser">LOAD</button>
                <button onClick={handleExport} className="px-2 py-1 border border-gray-600 text-gray-400 hover:border-[#39ff14] hover:text-[#39ff14]" title="Export JSON">EXPORT</button>
                <button onClick={handleImport} className="px-2 py-1 border border-gray-600 text-gray-400 hover:border-[#39ff14] hover:text-[#39ff14]" title="Import JSON">IMPORT</button>
                <span className="w-px h-4 bg-gray-600 mx-1" />
                <button
                    type="button"
                    onClick={resetLayout}
                    className="flex items-center gap-1 px-2 py-1 border border-gray-600 text-gray-400 hover:border-[#b026ff] hover:text-[#b026ff]"
                    title="Reset window layout"
                    aria-label="Reset window layout"
                    data-testid="reset-layout-button"
                >
                    <RotateCcw size={10} /> LAYOUT
                </button>
            </div>
        </div>
      </div>

      {/* Free-form workspace — every panel is its own movable, resizable window */}
      <WorkspaceCanvas
        canvasRef={canvasRef}
        canvasSize={canvasSize}
        layout={windowLayout}
        order={windowOrder}
        floating={isDesktopLayout}
        badges={{ loops: `(${loops.length})` }}
        panels={workspacePanels}
        onFocusPanel={focusPanel}
        onMovePanel={movePanel}
        onResizePanel={resizePanel}
        onToggleCollapsed={toggleCollapsed}
        onToggleMaximized={toggleMaximized}
      />

      {/* Footer Decoration */}
      <div className="fixed bottom-2 right-4 text-[9px] text-gray-600 font-mono hidden md:block z-50 pointer-events-none">
        SYSTEM_STATUS: OPERATIONAL :: MEMORY: 64TB :: IRKEN_EMPIRE_V2.0
      </div>

    </div>
  );
};

export default App;

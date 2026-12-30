import React from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { Sequencer } from './Sequencer';
import type { SongData, StepsPerPattern } from '../types';

const STEP_OPTIONS: readonly StepsPerPattern[] = [8, 16, 32] as const;

export interface SequencerPanelProps {
  song: SongData;
  currentStep: number;
  selectedStep: number;
  cancelStep: number;
  selectedTrackId: string;
  draggedTrackId: string | null;
  dropTargetTrackId: string | null;
  onSetStepsPerPattern: (steps: StepsPerPattern) => void;
  onSetSwing: (swing: number) => void;
  onAddTrack: () => void;
  onSelectTrack: (trackId: string) => void;
  onStepSelect: (step: number) => void;
  onStepToggle: (trackId: string, step: number) => void;
  onMoveTrack: (trackId: string, direction: 'up' | 'down') => void;
  onDuplicateTrack: (trackId: string) => void;
  onRemoveTrack: (trackId: string) => void;
  onToggleMute: (trackId: string, muted: boolean) => void;
  onToggleSolo: (trackId: string, solo: boolean) => void;
  onTrackDragStart: (e: React.DragEvent, trackId: string) => void;
  onTrackDragOver: (e: React.DragEvent, trackId: string) => void;
  onTrackDragLeave: () => void;
  onTrackDrop: (e: React.DragEvent, trackId: string) => void;
  onTrackDragEnd: () => void;
}

export const SequencerPanel: React.FC<SequencerPanelProps> = ({
  song,
  currentStep,
  selectedStep,
  cancelStep,
  selectedTrackId,
  draggedTrackId,
  dropTargetTrackId,
  onSetStepsPerPattern,
  onSetSwing,
  onAddTrack,
  onSelectTrack,
  onStepSelect,
  onStepToggle,
  onMoveTrack,
  onDuplicateTrack,
  onRemoveTrack,
  onToggleMute,
  onToggleSolo,
  onTrackDragStart,
  onTrackDragOver,
  onTrackDragLeave,
  onTrackDrop,
  onTrackDragEnd,
}) => {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-gray-800 pb-2">
        <span className="text-[10px] text-gray-500">TRACKS: {song.tracks.length}</span>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-gray-500">STEPS:</span>
            {STEP_OPTIONS.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => onSetStepsPerPattern(n)}
                className={`px-2 py-0.5 text-[10px] border ${
                  song.stepsPerPattern === n
                    ? 'border-[#39ff14] bg-[#39ff14] text-black'
                    : 'border-gray-600 text-gray-400 hover:border-gray-500'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-gray-500">SWING:</span>
            <input
              type="range"
              min={0}
              max={100}
              value={song.swing}
              onChange={(e) => onSetSwing(Number(e.target.value))}
              className="w-16 h-1.5 accent-[#b026ff]"
              aria-label="Swing amount"
            />
            <span className="text-[9px] text-gray-500 w-6">{song.swing}%</span>
          </div>
          <button
            type="button"
            onClick={onAddTrack}
            className="flex items-center gap-1 px-2 py-1 text-[10px] border border-[#39ff14] text-[#39ff14] hover:bg-[#39ff14] hover:text-black"
            title="Add track"
          >
            <Plus size={10} /> ADD
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 space-y-3 overflow-y-auto pr-1 custom-scrollbar">
        {song.tracks.map((track) => {
          const isDragging = draggedTrackId === track.id;
          const isDropTarget = dropTargetTrackId === track.id;
          const isSelected = selectedTrackId === track.id;
          return (
            <div
              key={track.id}
              draggable
              onDragStart={(e) => onTrackDragStart(e, track.id)}
              onDragOver={(e) => onTrackDragOver(e, track.id)}
              onDragLeave={onTrackDragLeave}
              onDrop={(e) => onTrackDrop(e, track.id)}
              onDragEnd={onTrackDragEnd}
              className={`transition-all duration-200 p-1 rounded border-l-2 relative overflow-hidden group cursor-move ${
                isDragging ? 'opacity-50 scale-95' : ''
              } ${
                isDropTarget ? 'border-[#39ff14] bg-[#39ff14]/20 shadow-[0_0_15px_rgba(57,255,20,0.4)]' : ''
              } ${
                isSelected ? 'border-[#b026ff] bg-[#b026ff]/5' : 'border-gray-800 hover:bg-white/5'
              }`}
            >
              {isSelected && (
                <div className="absolute inset-0 bg-gradient-to-r from-[#b026ff]/10 to-transparent pointer-events-none" />
              )}
              <div className="flex items-center gap-2 w-full">
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleMute(track.id, !track.muted)}
                    className={`w-7 h-7 flex items-center justify-center text-[10px] font-bold border ${
                      track.muted
                        ? 'bg-[#ff0055]/30 border-[#ff0055] text-[#ff0055]'
                        : 'border-gray-600 text-gray-400 hover:border-gray-500'
                    }`}
                    title={track.muted ? 'Unmute' : 'Mute'}
                  >
                    M
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleSolo(track.id, !track.solo)}
                    className={`w-7 h-7 flex items-center justify-center text-[10px] font-bold border ${
                      track.solo
                        ? 'bg-[#39ff14]/30 border-[#39ff14] text-[#39ff14]'
                        : 'border-gray-600 text-gray-400 hover:border-gray-500'
                    }`}
                    title={track.solo ? 'Unsolo' : 'Solo'}
                  >
                    S
                  </button>
                </div>
                <div className="flex-1 min-w-0 cursor-pointer" onClick={() => onSelectTrack(track.id)}>
                  <Sequencer
                    track={track}
                    stepsPerPattern={song.stepsPerPattern}
                    currentStep={currentStep}
                    selectedStep={selectedStep}
                    cancelStep={cancelStep}
                    onStepSelect={onStepSelect}
                    onStepToggle={(step) => onStepToggle(track.id, step)}
                  />
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onMoveTrack(track.id, 'up')}
                    disabled={song.tracks.indexOf(track) === 0}
                    className="w-6 h-8 flex items-center justify-center border border-gray-700 text-gray-500 hover:border-[#39ff14] hover:text-[#39ff14] disabled:opacity-30"
                    title="Move up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => onMoveTrack(track.id, 'down')}
                    disabled={song.tracks.indexOf(track) === song.tracks.length - 1}
                    className="w-6 h-8 flex items-center justify-center border border-gray-700 text-gray-500 hover:border-[#39ff14] hover:text-[#39ff14] disabled:opacity-30"
                    title="Move down"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateTrack(track.id)}
                    className="w-6 h-8 flex items-center justify-center border border-gray-700 text-gray-500 hover:border-[#39ff14] hover:text-[#39ff14]"
                    title="Duplicate"
                  >
                    <Copy size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveTrack(track.id)}
                    disabled={song.tracks.length <= 1}
                    className="w-6 h-8 flex items-center justify-center border border-gray-700 text-gray-500 hover:border-[#ff0055] hover:text-[#ff0055] disabled:opacity-30"
                    title="Remove"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

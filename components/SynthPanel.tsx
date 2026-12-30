import React from 'react';
import { Activity, Zap } from 'lucide-react';
import { Knob } from './Knob';
import type { Track } from '../types';

const WAVEFORMS: readonly Track['params']['waveform'][] = ['sine', 'square', 'sawtooth', 'triangle'] as const;

export interface SynthPanelProps {
  track: Track | undefined;
  onAudition: () => void;
  onVolumeChange: (value: number) => void;
  onPanChange: (value: number) => void;
  onParamChange: (param: keyof Track['params'], value: number) => void;
  onWaveformChange: (waveform: Track['params']['waveform']) => void;
}

export const SynthPanel: React.FC<SynthPanelProps> = ({
  track,
  onAudition,
  onVolumeChange,
  onPanChange,
  onParamChange,
  onWaveformChange,
}) => {
  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <div className="absolute top-0 right-0 p-2 opacity-30 pointer-events-none" aria-hidden="true">
        <Activity size={100} className="text-[#39ff14]/10" />
      </div>

      <div className="mb-4 border-b border-[#b026ff]/30 pb-2 shrink-0 flex justify-between items-end gap-2">
        <div className="min-w-0">
          <div className="text-[10px] text-gray-400 uppercase tracking-widest mb-1 flex items-center gap-2">
            <span>TRACK_PARAMS</span>
          </div>
          <div
            className="text-2xl font-bold text-[#b026ff] neon-text-purple truncate glitch"
            data-text={track ? track.name : 'NULL'}
          >
            {track ? track.name : 'NO_SELECTION'}
          </div>
        </div>
        {track && (
          <button
            type="button"
            onClick={onAudition}
            className="mb-1 shrink-0 px-3 py-1 bg-[#b026ff]/20 border border-[#b026ff] text-[#b026ff] text-[10px] font-bold uppercase hover:bg-[#b026ff] hover:text-black transition-colors flex items-center gap-2 shadow-[0_0_10px_rgba(176,38,255,0.3)] hover:shadow-[0_0_15px_rgba(176,38,255,0.6)]"
          >
            <Zap size={10} /> AUDITION
          </button>
        )}
      </div>

      {track ? (
        <div className="space-y-6 overflow-y-auto pr-1 custom-scrollbar flex-1 min-h-0 pb-2">
          <div className="bg-black/40 p-4 rounded border border-gray-800 relative group hover:border-[#b026ff]/50 transition-colors">
            <div className="absolute -top-2 left-3 bg-black px-1 text-[10px] text-[#b026ff] uppercase tracking-wider font-bold">
              Track Mix
            </div>
            <div className="flex flex-wrap justify-between mt-2">
              <Knob label="VOL" value={track.volume} min={0} max={2} onChange={onVolumeChange} color="text-[#b026ff]" />
              <Knob label="PAN" value={track.pan} min={-1} max={1} onChange={onPanChange} color="text-[#b026ff]" />
            </div>
          </div>

          {track.type !== 'audio' && (
            <>
              <div className="bg-black/40 p-4 rounded border border-gray-800 relative group hover:border-[#39ff14]/50 transition-colors">
                <div className="absolute -top-2 left-3 bg-black px-1 text-[10px] text-[#39ff14] uppercase tracking-wider font-bold">
                  Envelope (ADSR)
                </div>
                <div className="flex flex-wrap justify-between mt-2">
                  <Knob label="ATK" value={track.params.attack} min={0.01} max={2} onChange={(v) => onParamChange('attack', v)} />
                  <Knob label="DEC" value={track.params.decay} min={0.01} max={2} onChange={(v) => onParamChange('decay', v)} />
                  <Knob label="SUS" value={track.params.sustain} min={0} max={1} onChange={(v) => onParamChange('sustain', v)} />
                  <Knob label="REL" value={track.params.release} min={0.01} max={3} onChange={(v) => onParamChange('release', v)} />
                </div>
              </div>

              <div className="bg-black/40 p-4 rounded border border-gray-800 relative group hover:border-[#b026ff]/50 transition-colors">
                <div className="absolute -top-2 left-3 bg-black px-1 text-[10px] text-[#b026ff] uppercase tracking-wider font-bold">
                  Filter &amp; Amp
                </div>
                <div className="flex flex-wrap justify-between mt-2">
                  <Knob
                    label="CUTOFF"
                    value={track.params.filterCutoff}
                    min={20}
                    max={10000}
                    step={10}
                    color="text-[#b026ff]"
                    onChange={(v) => onParamChange('filterCutoff', v)}
                  />
                  <Knob
                    label="RES"
                    value={track.params.filterRes}
                    min={0}
                    max={20}
                    color="text-[#b026ff]"
                    onChange={(v) => onParamChange('filterRes', v)}
                  />
                  <Knob
                    label="GAIN"
                    value={track.params.gain}
                    min={0}
                    max={1}
                    color="text-[#ff0055]"
                    onChange={(v) => onParamChange('gain', v)}
                  />
                </div>
              </div>

              <div className="bg-black/40 p-4 rounded border border-gray-800 relative">
                <div className="absolute -top-2 left-3 bg-black px-1 text-[10px] text-gray-400 uppercase tracking-wider font-bold">
                  Oscillator Type
                </div>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {WAVEFORMS.map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => onWaveformChange(type)}
                      className={`
                        py-2 text-[10px] uppercase font-bold border transition-all duration-200
                        ${
                          track.params.waveform === type
                            ? 'bg-[#39ff14] text-black border-[#39ff14] shadow-[0_0_10px_#39ff14]'
                            : 'text-gray-400 border-gray-800 hover:border-gray-600 hover:text-white bg-black/50'
                        }
                      `}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="text-[10px] text-gray-600">Select a track in the sequence matrix.</div>
      )}
    </div>
  );
};

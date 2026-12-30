import React from 'react';
import { Activity, LayoutGrid, Music, Sliders, Sparkles, Upload, Zap } from 'lucide-react';
import type { PanelId } from '../lib/windowLayout';

export interface PanelMeta {
  title: string;
  icon: React.ReactNode;
  accentClass: string;
  /** Padding for the window body while floating. */
  bodyClassName: string;
  /** Body height used when panels stack in normal flow (small screens). */
  flowHeightClass: string;
}

export const PANEL_META: Record<PanelId, PanelMeta> = {
  visualizer: {
    title: 'VISUAL_FEED',
    icon: <Activity size={12} />,
    accentClass: 'text-[#39ff14]',
    bodyClassName: 'p-0',
    flowHeightClass: 'h-40',
  },
  sequencer: {
    title: 'SEQUENCE_MATRIX',
    icon: <Zap size={12} />,
    accentClass: 'text-[#39ff14]',
    bodyClassName: 'p-3',
    flowHeightClass: 'h-[400px]',
  },
  drumpads: {
    title: 'DRUM_PAD_RACK',
    icon: <LayoutGrid size={12} />,
    accentClass: 'text-[#39ff14]',
    bodyClassName: 'p-3',
    flowHeightClass: 'h-[330px]',
  },
  sampler: {
    title: 'AUDIO_SAMPLER',
    icon: <Upload size={12} />,
    accentClass: 'text-[#39ff14]',
    bodyClassName: 'p-3',
    flowHeightClass: 'h-[340px]',
  },
  synth: {
    title: 'PARAMETER_CONTROL',
    icon: <Sliders size={12} />,
    accentClass: 'text-[#b026ff]',
    bodyClassName: 'p-3',
    flowHeightClass: 'h-[400px]',
  },
  loops: {
    title: 'LOOP_LIBRARY',
    icon: <Music size={12} />,
    accentClass: 'text-[#b026ff]',
    bodyClassName: 'p-3',
    flowHeightClass: 'h-[240px]',
  },
  hf: {
    title: 'HF_CREATIVE_ENGINE',
    icon: <Sparkles size={12} />,
    accentClass: 'text-[#ff0055]',
    bodyClassName: 'p-3',
    flowHeightClass: 'h-[230px]',
  },
};

import React from 'react';
import {Composition} from 'remotion';
import {Short} from './Short';
import subtitleJson from '../subtitulos/voz.json';

const FPS = 30;
const lastEnd = (subtitleJson.segments as {end: number}[]).reduce((m: number, s) => Math.max(m, s.end), 0);
const durationInFrames = Math.ceil((lastEnd + 1.2) * FPS);

export const RemotionRoot: React.FC = () => (
  <Composition id="Short" component={Short} width={1080} height={1920} fps={FPS} durationInFrames={durationInFrames} />
);
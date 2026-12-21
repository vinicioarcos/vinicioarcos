import React from 'react';
import {Composition} from 'remotion';
import {Bolsas} from './Bolsas';
export const FPS = 30;
export const DURATION = Math.ceil(52.4 * FPS);
export const Root: React.FC = () => (
  <Composition id="Bolsas" component={Bolsas} durationInFrames={DURATION} fps={FPS} width={1080} height={1920} />
);

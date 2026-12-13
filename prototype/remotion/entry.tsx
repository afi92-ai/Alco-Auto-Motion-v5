import React from 'react';
import { Composition, registerRoot } from 'remotion';
import { AlcoPrototype } from './Composition';
import { video } from './contract';
import type { PrototypeProps } from './contract';

const defaults: PrototypeProps = { sourceUrl: '', label: '', captions: [], headlines: [], treatments: [] };
registerRoot(() => <Composition {...video} component={AlcoPrototype} defaultProps={defaults}
  calculateMetadata={({ props }) => ({ durationInFrames: props.durationInFrames ?? video.durationInFrames })} />);

import { createContext, useContext, useReducer, type Dispatch } from 'react';
import type { GNSSState, GNSSAction } from '../types/gnss';
import { initialGNSSState } from '../types/gnss';

const MAX_RAW_SENTENCES = 100;
const MAX_TRACK_POINTS = 5000;

function gnssReducer(state: GNSSState, action: GNSSAction): GNSSState {
  switch (action.type) {
    case 'UPDATE_POSITION':
      return { ...state, position: action.position };
    case 'UPDATE_VELOCITY':
      return { ...state, velocity: action.velocity };
    case 'UPDATE_FIX':
      return { ...state, fix: { ...state.fix, ...action.fix } };
    case 'UPDATE_SATELLITES':
      return { ...state, satellites: action.satellites };
    case 'UPDATE_TIME':
      return { ...state, time: action.time };
    case 'ADD_RAW_SENTENCE': {
      const raw = [...state.rawSentences, action.sentence];
      if (raw.length > MAX_RAW_SENTENCES) raw.splice(0, raw.length - MAX_RAW_SENTENCES);
      return { ...state, rawSentences: raw };
    }
    case 'ADD_TRACK_POINT': {
      const track = [...state.trackPoints, action.position];
      if (track.length > MAX_TRACK_POINTS) track.splice(0, track.length - MAX_TRACK_POINTS);
      return { ...state, trackPoints: track };
    }
    case 'RESET':
      return initialGNSSState;
    default:
      return state;
  }
}

export function useGNSSReducer() {
  return useReducer(gnssReducer, initialGNSSState);
}

export const GNSSContext = createContext<{
  state: GNSSState;
  dispatch: Dispatch<GNSSAction>;
}>({
  state: initialGNSSState,
  dispatch: () => {},
});

export function useGNSSState() {
  return useContext(GNSSContext);
}

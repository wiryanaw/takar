import { createContext, useContext } from 'react';

/* Global actions reachable from any screen (quick actions, empty states, search). */
export interface Actions {
  logWeight: (date?: string) => void;
  addMeasurements: () => void;
}
export const ActionsCtx = createContext<Actions | null>(null);
export const useActions = () => useContext(ActionsCtx)!;

// src/tour/TourContext.tsx
//
// Minimal engine behind the spotlight coach-mark tour (src/tour/SpotlightOverlay.tsx).
// Mirrors Android's TapTargetSequence: a tour is a list of steps, each naming
// a registered target by key; the overlay measures that target on screen and
// shows a circular spotlight + title/description over it, advancing to the
// next step on tap.
//
// Targets (src/tour/TourTarget.tsx) register a measure function rather than a
// static position, because some targets (e.g. the Home screen's profile
// card) aren't mounted yet when a tour starts from another screen -- the
// engine polls until the target appears and reports a real size.

import {createContext, useCallback, useContext, useRef, useState} from 'react';
import {Dimensions} from 'react-native';

export type TourMeasurement = {x: number; y: number; width: number; height: number};
export type TourMeasurer = () => Promise<TourMeasurement | null>;

export type TourStep = {
  key: string;
  titleKey: string;
  descriptionKey: string;
  /** Spotlight radius in dp (Java TapTarget.targetRadius); default 50. */
  radius?: number;
  /** Force the text above/below the target (Java picks by target position). */
  textPosition?: 'above' | 'below';
  /** Target a fixed spot (fractions of the window) instead of a registered view. */
  fixed?: {x: number; y: number};
  /** Runs when the user taps this step's target (Java: the real click the target stands for). */
  onExit?: () => void;
  /** A tap anywhere advances, not only on the target (Java's add-option sheet). */
  anyTapAdvances?: boolean;
  /** Wait before measuring (lets a sheet/animation settle). */
  delayMs?: number;
};

type TourContextValue = {
  registerMeasurer: (key: string, measurer: TourMeasurer) => void;
  unregisterMeasurer: (key: string) => void;
  activeStep: TourStep | null;
  activeMeasurement: TourMeasurement | null;
  /** True from startTour until the tour finishes or is abandoned. */
  tourActive: boolean;
  /** onFinish gets false when a target never appeared and the tour was abandoned. */
  startTour: (
    steps: TourStep[],
    onFinish?: (completed: boolean) => void,
    options?: {skippable?: boolean},
  ) => void;
  /** True while the running tour may be dismissed with skipTour. */
  skippable: boolean;
  /** The user dismisses a skippable tour; it counts as completed. */
  skipTour: () => void;
  /** Drops a running tour without calling onFinish. */
  cancelTour: () => void;
  advance: () => void;
};

const TourContext = createContext<TourContextValue | null>(null);

const MAX_RETRIES = 20;
const RETRY_DELAY_MS = 100;

export function TourProvider({children}: {children: React.ReactNode}) {
  const measurers = useRef<Map<string, TourMeasurer>>(new Map());
  const steps = useRef<TourStep[]>([]);
  const stepIndex = useRef(0);
  const onFinishRef = useRef<((completed: boolean) => void) | undefined>(undefined);
  // Guards against a stale retry loop (from an abandoned/superseded tour)
  // resolving after a newer one has already started.
  const tourToken = useRef(0);

  const [activeStep, setActiveStep] = useState<TourStep | null>(null);
  const [activeMeasurement, setActiveMeasurement] = useState<TourMeasurement | null>(null);
  const [tourActive, setTourActive] = useState(false);
  const [skippable, setSkippable] = useState(false);

  const registerMeasurer = useCallback((key: string, measurer: TourMeasurer) => {
    measurers.current.set(key, measurer);
  }, []);
  const unregisterMeasurer = useCallback((key: string) => {
    measurers.current.delete(key);
  }, []);

  const resolveStep = useCallback((token: number, index: number, attemptsLeft: number) => {
    const step = steps.current[index];
    if (!step) return;
    const measurer = measurers.current.get(step.key);
    const win = Dimensions.get('window');
    const fallbackMeasurement = measurer ? measurer() : Promise.resolve(null);
    const measurementPromise = step.fixed
      ? Promise.resolve({x: step.fixed.x * win.width, y: step.fixed.y * win.height, width: 0, height: 0})
      : fallbackMeasurement;

    void measurementPromise.then(measurement => {
      if (token !== tourToken.current) return; // superseded
      if (measurement) {
        stepIndex.current = index;
        setActiveStep(step);
        setActiveMeasurement(measurement);
      } else if (attemptsLeft > 0) {
        setTimeout(() => resolveStep(token, index, attemptsLeft - 1), RETRY_DELAY_MS);
      } else {
        // Target never appeared; abandon rather than show a broken spotlight.
        setActiveStep(null);
        setActiveMeasurement(null);
        setTourActive(false);
        const done = onFinishRef.current;
        onFinishRef.current = undefined;
        done?.(false);
      }
    });
  }, []);

  const startTour = useCallback((
    newSteps: TourStep[],
    onFinish?: (completed: boolean) => void,
    options?: {skippable?: boolean},
  ) => {
    setSkippable(!!options?.skippable);
    onFinishRef.current = onFinish;
    tourToken.current += 1;
    setTourActive(true);
    steps.current = newSteps;
    setTimeout(() => resolveStep(tourToken.current, 0, MAX_RETRIES), newSteps[0]?.delayMs ?? 0);
  }, [resolveStep]);

  const cancelTour = useCallback(() => {
    tourToken.current += 1;
    onFinishRef.current = undefined;
    setActiveStep(null);
    setActiveMeasurement(null);
    setTourActive(false);
  }, []);

  const skipTour = useCallback(() => {
    const done = onFinishRef.current;
    cancelTour();
    done?.(true);
  }, [cancelTour]);

  const advance = useCallback(() => {
    steps.current[stepIndex.current]?.onExit?.();
    const next = stepIndex.current + 1;
    if (next >= steps.current.length) {
      setActiveStep(null);
      setActiveMeasurement(null);
      setTourActive(false);
      const done = onFinishRef.current;
      onFinishRef.current = undefined;
      done?.(true);
      return;
    }
    const token = tourToken.current;
    setTimeout(() => resolveStep(token, next, MAX_RETRIES), steps.current[next]?.delayMs ?? 0);
  }, [resolveStep]);

  return (
    <TourContext.Provider
      value={{registerMeasurer, unregisterMeasurer, activeStep, activeMeasurement, tourActive, startTour, skippable, skipTour, cancelTour, advance}}
    >
      {children}
    </TourContext.Provider>
  );
}

export function useTour() {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error('useTour must be used within a TourProvider');
  return ctx;
}
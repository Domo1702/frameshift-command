import { useEffect, useState } from 'react';
import { hudReplay, type ReplayFrame } from '../../../lib/tactical-hud/client';

/** A recorded journal scenario replayed one event at a time, or played at a chosen speed until its last frame. */
export function useJournalReplay() {
  // WHY: one replay state machine; the loader, the playback timer and the controls share the cursor and frame.
  const [scenario, select] = useState<string>('Flight and missions');
  const [cursor, step] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [playing, play] = useState(false);
  const [frame, setFrame] = useState<ReplayFrame>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    void hudReplay(scenario, cursor).then(
      (next) => {
        if (active) {
          setFrame(next);
          setError(false);
        }
      },
      () => {
        if (active) {
          setError(true);
          play(false);
        }
      },
    );
    return () => {
      active = false;
    };
  }, [scenario, cursor]);
  // Playback stops on the last frame.
  if (playing && frame && frame.cursor === cursor && frame.nextDelayMs === null) play(false);
  useEffect(() => {
    if (!playing || !frame || frame.cursor !== cursor || frame.nextDelayMs === null) return;
    const timer = window.setTimeout(() => step(cursor + 1), frame.nextDelayMs / speed);
    return () => window.clearTimeout(timer);
  }, [playing, frame, cursor, speed]);
  function choose(next: string) {
    play(false);
    setFrame(undefined);
    step(0);
    select(next);
  }
  function stepTo(next: number) {
    play(false);
    step(next);
  }
  return { scenario, choose, cursor, stepTo, speed, setSpeed, playing, play, frame, error };
}

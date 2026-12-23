/** A tool answer that declines a voice request: Elite Intel sends `code` and `message` back as the call's error. */
export type Refusal = { ok: false; code: string; message: string };

export function refusal(code: string, message: string): Refusal {
  return { ok: false, code, message };
}

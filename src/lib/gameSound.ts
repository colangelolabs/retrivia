/** Plays a question's sound on the host's device when no TV has joined. Sound can only start after a press, so call unlock from one. */
export function soundPlayer() {
  let ctx: AudioContext | null = null;
  let playing: AudioBufferSourceNode | null = null;
  let kept: { ref: string; sound: AudioBuffer } | null = null;
  const stop = () => { try { playing?.stop(); } catch { /* already over */ } playing = null; };
  return {
    stop,
    unlock() {
      ctx ??= new AudioContext();
      if (ctx.state === 'suspended') void ctx.resume();
    },
    /** `address` finds the sound: a file on this site, or a base64 data address. */
    async play(ref: string, address: () => Promise<string>) {
      if (!ctx) return;
      if (kept?.ref !== ref) kept = { ref, sound: await ctx.decodeAudioData(await bytes(await address())) };
      stop();
      playing = ctx.createBufferSource();
      playing.buffer = kept.sound;
      playing.connect(ctx.destination);
      playing.start();
    },
  };
}

// The content security policy does not let fetch read a data address.
async function bytes(address: string): Promise<ArrayBuffer> {
  if (!address.startsWith('data:')) return (await fetch(address)).arrayBuffer();
  return Uint8Array.from(atob(address.slice(address.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer;
}

// Mic loudness: an AudioWorklet posts the RMS of each ~50 ms block (about 20 Hz).
// Built from a source string through a Blob URL, like upstream's pcmStreamingWorklet.

export const METER_HZ = 20;

export const METER_WORKLET_SOURCE = `
class PeRmsMeter extends AudioWorkletProcessor {
  constructor() {
    super();
    this._block = Math.round(sampleRate / ${METER_HZ});
    this._sum = 0;
    this._n = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      this._sum += ch[i] * ch[i];
      if (++this._n >= this._block) {
        this.port.postMessage(Math.sqrt(this._sum / this._n));
        this._sum = 0;
        this._n = 0;
      }
    }
    return true;
  }
}
registerProcessor("pe-rms-meter", PeRmsMeter);
`;

/** Starts metering a mic stream; returns a function that stops it. Does not stop the stream's tracks. */
export async function startMeter(stream: MediaStream, onRms: (rms: number) => void): Promise<() => void> {
  const ctx = new AudioContext();
  const url = URL.createObjectURL(new Blob([METER_WORKLET_SOURCE], { type: 'application/javascript' }));
  try {
    await ctx.audioWorklet.addModule(url);
  } catch (e) {
    void ctx.close();
    throw e;
  } finally {
    URL.revokeObjectURL(url);
  }
  const source = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, 'pe-rms-meter', { channelCount: 1, channelCountMode: 'explicit' });
  node.port.onmessage = (e) => onRms(e.data as number);
  source.connect(node);
  return () => {
    node.port.onmessage = null;
    source.disconnect();
    void ctx.close();
  };
}

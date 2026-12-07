// AudioWorklet for the live recording (loaded by src/lib/recording.ts).
// Takes the microphone at the AudioContext rate (usually 48 kHz), downsamples it to
// 16 kHz mono by averaging, and posts ~100 ms chunks of PCM signed 16-bit little-endian
// (the format the backend forwards to Speechmatics) as transferable ArrayBuffers.

class PcmRecorderProcessor extends AudioWorkletProcessor {
    constructor(options) {
        super();
        const target = options?.processorOptions?.targetSampleRate ?? 16000;
        // `sampleRate` is the AudioContext rate (global of the worklet scope)
        this.ratio = sampleRate / target;
        this.position = 0;
        this.sum = 0;
        this.count = 0;
        this.chunkLength = Math.round(target / 10); // 100 ms
        this.chunk = new Int16Array(this.chunkLength);
        this.index = 0;
    }

    process(inputs) {
        const channel = inputs[0] && inputs[0][0];
        if (!channel) return true;

        for (let i = 0; i < channel.length; i++) {
            this.sum += channel[i];
            this.count += 1;
            this.position += 1;
            if (this.position < this.ratio) continue;

            this.position -= this.ratio;
            const sample = Math.max(-1, Math.min(1, this.sum / this.count));
            this.chunk[this.index++] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
            this.sum = 0;
            this.count = 0;

            if (this.index === this.chunkLength) {
                this.port.postMessage(this.chunk.buffer, [this.chunk.buffer]);
                this.chunk = new Int16Array(this.chunkLength);
                this.index = 0;
            }
        }
        return true;
    }
}

registerProcessor("pcm-recorder", PcmRecorderProcessor);

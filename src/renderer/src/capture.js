// AudioWorklet receives mono 16 kHz audio. Post 50 ms frames for speech detection.
class Capture extends AudioWorkletProcessor {
  frame = new Float32Array(800)
  offset = 0

  process(inputs) {
    const samples = inputs[0]?.[0]
    if (samples) {
      for (const sample of samples) {
        this.frame[this.offset++] = sample
        if (this.offset === this.frame.length) {
          this.port.postMessage(this.frame, [this.frame.buffer])
          this.frame = new Float32Array(800)
          this.offset = 0
        }
      }
    }
    return true
  }
}

registerProcessor('glyphh-capture', Capture)

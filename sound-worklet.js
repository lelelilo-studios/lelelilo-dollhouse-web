const load = async code => (await WebAssembly.instantiate(code, {})).instance.exports;
if (typeof registerProcessor === 'undefined') {
  onmessage = async e => {
    const game = await load(e.data);
    game.sound_start();
    const all = game.memory.buffer.slice(0);
    postMessage(all, [all]);
  };
} else {
  registerProcessor('lelelilo-sound', class extends AudioWorkletProcessor {
    constructor() {
      super();
      this.waiting = [];
      this.port.onmessage = e => { if (e.data.code) this.begin(e.data); else if (this.game) this.take(e.data); else this.waiting.push(e.data); };
    }
    async begin({ code, memory }) {
      const game = await load(code);
      if (memory) {
        const more = memory.byteLength - game.memory.buffer.byteLength;
        if (more > 0) game.memory.grow(more / 65536);
        new Uint8Array(game.memory.buffer).set(new Uint8Array(memory));
      } else game.sound_start();
      this.game = game;
      for (const w of this.waiting.splice(0)) this.take(w);
    }
    memory() {
      if (!this.view || this.view.buffer !== this.game.memory.buffer) this.view = new Float32Array(this.game.memory.buffer);
      return this.view;
    }
    take(what) {
      if (what.pcm) {
        const at = this.game.sound_voice_room(what.pcm.length) >>> 2;
        this.memory().set(what.pcm, at);
        this.game.sound_voice(what.voice);
        return;
      }
      for (let i = 0; i + 4 < what.length; i += 5) this.game.sound_ask(what[i], what[i + 1], what[i + 2], what[i + 3], what[i + 4]);
    }
    process(_, outputs) {
      const [left, right] = outputs[0];
      if (!this.game) return true;
      const at = this.game.sound_fill() >>> 2;
      const from = this.memory();
      for (let i = 0; i < left.length; i++) { left[i] = from[at + i * 2]; if (right) right[i] = from[at + i * 2 + 1]; }
      return true;
    }
  });
}

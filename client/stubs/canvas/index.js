// jsdom does `try { require('canvas') } catch { Canvas = null }`. Throwing here keeps that fallback:
// an empty export would make jsdom believe canvas exists and crash on every <img src>.
throw new Error('node-canvas is stubbed out (client/stubs/canvas); jsdom runs without canvas support');

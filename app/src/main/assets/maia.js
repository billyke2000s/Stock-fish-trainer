'use strict';
// Maia-3 (Chessformer, 5M) running offline in a Web Worker via ONNX Runtime Web.
// Encoding and move vocabulary follow maia3-js 0.2.0 (MIT) / CSSLab maia3 (AGPL-3.0).
//
// Request:  {id, fens:[oldest..current], legal:['e2e4',...], elo, oppoElo, randomRate, topP}
// Response: {id, move:'e2e4'} or {id, error:'...'}
importScripts('ort.wasm.js');

const FILES = 'abcdefgh';
const CHANNEL = {P:0,N:1,B:2,R:3,Q:4,K:5,p:6,n:7,b:8,r:9,q:10,k:11};
let session;

// Board of a FEN as 64 entries, a1=0 … h8=63.
function squares(fen) {
    const board = new Array(64).fill(null);
    fen.split(' ')[0].split('/').forEach((row, i) => {
        let file = 0;
        for (const c of row) {
            if (c >= '1' && c <= '8') file += Number(c);
            else board[(7 - i) * 8 + file++] = c;
        }
    });
    return board;
}

// One (64,12) one-hot board, mirrored to White-to-move when Black is to play.
function tokenize(fen) {
    const black = fen.split(' ')[1] === 'b', board = squares(fen);
    const out = new Float32Array(64 * 12);
    for (let sq = 0; sq < 64; sq++) {
        let piece = board[black ? (7 - (sq >> 3)) * 8 + (sq & 7) : sq];
        if (!piece) continue;
        if (black) piece = piece === piece.toUpperCase() ? piece.toLowerCase() : piece.toUpperCase();
        out[sq * 12 + CHANNEL[piece]] = 1;
    }
    return out;
}

// (64, 96): 8 history slots, left-padded with the earliest board.
function historyTokens(fens) {
    const boards = fens.slice(-8).map(tokenize);
    while (boards.length < 8) boards.unshift(boards[0]);
    const out = new Float32Array(64 * 96);
    for (let sq = 0; sq < 64; sq++)
        for (let slot = 0; slot < 8; slot++)
            for (let c = 0; c < 12; c++) out[sq * 96 + slot * 12 + c] = boards[slot][sq * 12 + c];
    return out;
}

const mirror = uci => uci[0] + (9 - Number(uci[1])) + uci[2] + (9 - Number(uci[3])) + uci.slice(4);
function moveIndex(uci) {
    const sq = s => (Number(s[1]) - 1) * 8 + FILES.indexOf(s[0]);
    if (uci.length === 5) return 4096 + 32 * FILES.indexOf(uci[0]) + 4 * FILES.indexOf(uci[2]) + 'qrbn'.indexOf(uci[4]);
    return sq(uci.slice(0, 2)) * 64 + sq(uci.slice(2, 4));
}

async function load() {
    if (session) return session;
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = {mjs: new URL('ortwasm.mjs', self.location).href, wasm: new URL('ortwasm.wasm', self.location).href};
    const bytes = new Uint8Array(await (await fetch('maia.onnx')).arrayBuffer());
    session = await ort.InferenceSession.create(bytes, {executionProviders: ['wasm'], graphOptimizationLevel: 'all'});
    return session;
}

async function choose({fens, legal, elo, oppoElo, randomRate = 0, topP = 1}) {
    if (!legal.length) throw new Error('No legal moves');
    if (Math.random() < randomRate) return legal[Math.floor(Math.random() * legal.length)];
    const s = await load();
    const black = fens[fens.length - 1].split(' ')[1] === 'b';
    const result = await s.run({
        tokens: new ort.Tensor('float32', historyTokens(fens), [1, 64, 96]),
        self_elo: new ort.Tensor('int64', BigInt64Array.from([BigInt(Math.round(elo))]), [1]),
        oppo_elo: new ort.Tensor('int64', BigInt64Array.from([BigInt(Math.round(oppoElo ?? elo))]), [1]),
    });
    const logits = result.logits_move.data;
    // Softmax over legal moves only, then nucleus (top-p) sampling.
    const scored = legal.map(uci => ({uci, logit: logits[moveIndex(black ? mirror(uci) : uci)]}));
    const max = Math.max(...scored.map(m => m.logit));
    let sum = 0;
    for (const m of scored) sum += (m.p = Math.exp(m.logit - max));
    scored.forEach(m => m.p /= sum);
    scored.sort((a, b) => b.p - a.p);
    let kept = 1, cum = scored[0].p;
    while (kept < scored.length && cum < topP) cum += scored[kept++].p;
    let r = Math.random() * cum;
    for (let i = 0; i < kept; i++) if ((r -= scored[i].p) <= 0) return scored[i].uci;
    return scored[kept - 1].uci;
}

self.onmessage = async ({data}) => {
    try {
        if (data.warmup) { await load(); self.postMessage({id: data.id, ready: true}); return; }
        self.postMessage({id: data.id, move: await choose(data)});
    } catch (e) {
        self.postMessage({id: data.id, error: String(e && e.message || e)});
    }
};

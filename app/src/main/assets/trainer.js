'use strict';
const el = id => document.getElementById(id);
const game = new Chess();
const SVG_NS = 'http://www.w3.org/2000/svg';
function pieceArt(type) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox','0 0 64 64');
    svg.setAttribute('class','chess-piece');
    svg.setAttribute('aria-hidden','true');
    const use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href','#piece-'+type);
    svg.appendChild(use);
    return svg;
}
function showHistory() {
    const moves = game.history(), list = el('moves');
    if (list.dataset.history === moves.join(' ')) return;
    list.dataset.history = moves.join(' ');
    list.textContent = '';
    if (!moves.length) {
        const empty=document.createElement('span');
        empty.className='move-empty';
        empty.textContent='Your moves will appear here.';
        list.appendChild(empty);
        return;
    }
    for (let i=0;i<moves.length;i+=2) {
        const row=document.createElement('div');
        row.className='move-row';
        row.setAttribute('role','listitem');
        [String(i/2+1)+'.',moves[i]+mark(i),moves[i+1]?moves[i+1]+mark(i+1):''].forEach((value,j)=>{
            const cell=document.createElement('span');
            if(j===0)cell.className='move-number';
            cell.textContent=value;
            row.appendChild(cell);
        });
        list.appendChild(row);
    }
    list.scrollTop=list.scrollHeight;
}
// '??' blunder, '?' mistake, '?!' inaccuracy, '!' the engine's best move.
const mark = i => notes[i]?.mark || '';
// One scrolling line of moves under the board; tap a move to review it.
function showStrip() {
    const moves = game.history(), strip = el('strip-moves');
    strip.textContent = '';
    if (!moves.length) strip.textContent = mode==='local' ? 'White moves first.' : 'Your moves will appear here.';
    moves.forEach((san, i) => {
        if (i%2 === 0) {
            const number = document.createElement('span');
            number.className = 'strip-number';
            number.textContent = (i/2+1)+'.';
            strip.appendChild(number);
        }
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'strip-move'+(reviewPly===i+1 ? ' current' : '')+(/\?/.test(mark(i)) ? ' bad' : mark(i)==='!' ? ' best' : '');
        button.textContent = san+mark(i);
        button.onclick = () => enterReview(i+1);
        strip.appendChild(button);
    });
    const container = el('move-strip'), current = strip.querySelector('.current');
    if (current) container.scrollLeft = current.offsetLeft - container.clientWidth/2;
    else container.scrollLeft = container.scrollWidth;
}
const openings = [['e4','e5'],['e4','c5'],['d4','d5'],['e4','c6'],['Nf3','d5'],['c4','e5'],['d4','Nf6'],['e4','e6']];
let mode;
let worker, generation = 0, human, selected, pending, best, ready, previousOpening;
let bot = BOTS[BOTS.length-1], maia, maiaId = 0;
let boardFlipped=false, redoStack=[], lastEvaluation=null, promotionPending=null, openingPlies=0;
// Stockfish search limits. Whichever limit is reached first ends the search, so slow
// phones still answer within the time limit.
const ANALYSIS_SEARCH = 'depth 12 movetime 1500'; // coach checks and the Train opponent
const OPPONENT_SEARCH = 'depth 22 movetime 2000'; // Very hard: Stockfish playing to win
let downloadConfirm = false;
let reviewPly = null, liveStatus = null, pendingNote = null; // reviewing: the half-move shown; the live coach text to restore
let finalScore = null, resultSaved = false; // '1–0', '0–1' or '½–½' once the game is over
let showEval = localStorage.getItem('showEval') !== 'false';
const notes = []; // the coach's verdict on each of the player's moves, by half-move index
const tauntBridge = window.AndroidTaunts;
let tauntState = tauntBridge?.state() || 'unavailable';
let tauntProgress = 0;
let deferredTaunt = null, aiRetryTimer = null, aiRetries = 0;
let tauntRequest = 0;
let gameResult = null;
let offensiveBanter = localStorage.getItem('offensiveBanter') === 'true';
let shownTaunt = 0, greeted = false;
const recentTaunts = [];
const pendingTaunts = new Map();
function clearTaunts() {
    pendingTaunts.clear();
    tauntBridge?.clearReplies();
    deferredTaunt = null;
    el('move-taunt').textContent = '';
}
function resetTaunts() {
    greeted = false;
    clearTaunts();
}
const mateValue = 30000;
// The board is drawn from Black's side when the player has Black or flipped it.
const flipped = () => boardFlipped !== (mode!=='local' && human==='b');
function updateEvaluation() {
    el('eval-panel').hidden = true;
    const visible = !!mode && mode!=='local' && showEval;
    el('eval-bar').hidden = !visible;
    el('eval-chip').hidden = !visible;
    el('match').classList.toggle('no-eval', !visible);
    const button = el('toggle-eval');
    button.hidden = mode==='local';
    button.textContent = 'Eval: '+(showEval ? 'On' : 'Off');
    button.setAttribute('aria-pressed', String(showEval));
    if (!visible) return;
    const {score, mate} = lastEvaluation || {};
    const known = Number.isFinite(score);
    let share = known ? 50+50*Math.tanh(score/500) : 50; // White's share of the bar
    let text = !known ? '—' : (score>=0 ? '+' : '−')+(Number.isFinite(mate) && mate ? 'M'+Math.abs(mate) : Math.abs(score/100).toFixed(1));
    if (finalScore) {
        text = finalScore;
        share = finalScore==='1–0' ? 100 : finalScore==='0–1' ? 0 : 50;
    }
    el('eval-chip').textContent = text;
    el('eval-chip').title = finalScore ? 'Result' : 'Engine evaluation (+ is good for White)';
    // The bar fills upwards from the side sitting at the bottom of the board.
    el('eval-bar').classList.toggle('black-bottom', flipped());
    el('eval-bar-fill').style.height = (flipped() ? 100-share : share)+'%';
}
function setEvaluation(result, side=game.turn()) {
    const sign = side==='w' ? 1 : -1;
    lastEvaluation = Number.isFinite(result.score)
        ? {score:sign*result.score, mate:Number.isFinite(result.mate) ? sign*result.mate : null}
        : null;
}
function pliesToUndo() {
    return undoPlies({plies:game.history().length, turn:game.turn(), human, mode, openingPlies});
}
function updateToolbar() {
    el('undo').disabled = reviewPly!==null || !pliesToUndo();
    el('redo').disabled = reviewPly!==null || !redoStack.length;
    el('review').disabled = !game.history().length;
    updateEvaluation();
}
function afterManualEdit() {
    dismissResult();
    resetTaunts();
    generation++;
    worker?.terminate();
    worker = null;
    selected = pending = promotionPending = null;
    el('promotion-modal').hidden = true;
    ready = false;
    lastEvaluation = null;
    finalScore = null;
    if (ended()) return;
    if (mode==='local') {
        turn();
        return;
    }
    draw();
    message('Board updated', 'Checking the position…');
    worker = startEngine(turn);
}
// Starts a Stockfish worker and calls onReady once it accepts commands.
function startEngine(onReady) {
    const engine = new Worker('stockfish.js');
    engine.onmessage = ({data}) => {
        if (data==='uciok') {
            engine.postMessage('setoption name Hash value 16');
            engine.postMessage('isready');
        }
        if (data==='readyok') onReady();
    };
    engine.onerror = () => {
        if (engine !== worker) return;
        ready = false;
        message('Engine unavailable', 'Tap New game to restart.');
        draw();
    };
    engine.postMessage('uci');
    return engine;
}

const usesMaia = () => mode==='cpu' && bot.engine==='maia';
const opponent = () => mode==='cpu' ? bot.name : 'Stockfish';
const wait = ms => new Promise(resolve=>setTimeout(resolve, ms));
// Maia-3 runs in its own worker that stays loaded between games (the model is ~22 MB).
// Every request waits in maiaPending until the worker answers it, so a request that is
// overtaken by a newer one (after Undo or New game) is still settled, not leaked.
const maiaPending = new Map();
function maiaWorker() {
    if (maia) return maia;
    const engine = new Worker('maia.js');
    engine.onmessage = ({data}) => {
        const request = maiaPending.get(data.id);
        if (!request) return;
        maiaPending.delete(data.id);
        data.error ? request.reject(new Error(data.error)) : request.resolve(data);
    };
    engine.onerror = e => {
        e.preventDefault?.();
        if (maia === engine) maia = null;
        engine.terminate();
        for (const request of maiaPending.values()) request.reject(new Error(e.message || 'Maia worker failed'));
        maiaPending.clear();
    };
    return maia = engine;
}
function maiaRequest(payload) {
    const engine = maiaWorker(), id = ++maiaId;
    return new Promise((resolve, reject) => {
        maiaPending.set(id, {resolve, reject});
        engine.postMessage({id, ...payload});
    });
}
function fenHistory() {
    const replay = new Chess(), fens = [replay.fen()];
    for (const m of game.history({verbose:true})) { replay.move({from:m.from, to:m.to, promotion:m.promotion}); fens.push(replay.fen()); }
    return fens.slice(-8);
}
async function askMaia() {
    const [reply] = await Promise.all([
        maiaRequest({fens:fenHistory(), legal:game.moves({verbose:true}).map(uci), elo:bot.elo, randomRate:bot.randomRate, topP:bot.topP}),
        wait(450), // a short human-like pause; Maia itself answers almost instantly
    ]);
    return reply;
}
function message(title, note='', live=true) {
    if (live && reviewPly!==null) {
        liveStatus = [title, note];
        return;
    }
    el('status').textContent = title;
    el('note').textContent = note;
    el('message-body').scrollTop = 0;
}
function aiActive() {
    return tauntState === 'installed' && mode !== 'local' && !!mode && el('lobby').hidden;
}
function updateTauntToggle() {
    el('banter-settings').hidden=!mode || mode==='local';
    const button=el('toggle-taunts');
    const active=aiActive();
    button.hidden=!mode || mode==='local' || tauntState==='installed';
    button.disabled=!['missing','download-error','load-error'].includes(tauntState);
    button.removeAttribute('aria-pressed');
    const modelStatus = {
        missing: downloadConfirm ? 'You’re on mobile data · tap again to download 253 MB'
            : 'Download AI dialogue (253 MB)',
        downloading: 'Downloading Gemma 3 270M… ' + tauntProgress + '%',
        'download-error': 'AI download failed · retry',
        'load-error': 'AI failed to load · retry',
        unavailable: 'Local AI unavailable on this device',
        installed: 'Gemma 3 270M · available offline'
    }[tauntState];
    button.textContent = tauntState === 'installed' ? '' : modelStatus;
    el('model-info').textContent = tauntState === 'installed' ? modelStatus : '';
    tauntBridge?.enable(active);
}
// The 253 MB dialogue model is only downloaded when the player asks for it, with an
// extra confirmation tap on mobile data.
function downloadModel() {
    if (tauntBridge?.metered?.() && !downloadConfirm) {
        downloadConfirm = true;
        updateTauntToggle();
        return;
    }
    downloadConfirm = false;
    clearTimeout(aiRetryTimer);
    aiRetries = 0;
    tauntBridge?.download();
}
// Asks the dialogue model for a line. move: taunts.moveDetails of the player's move;
// facts: insight.analyse of it (Stockfish's verdict on what it did); reply: the
// opponent's answer, if it has already been played.
function requestTaunt(event, move=null, facts=null, reply=null, attempt=0) {
    if (!mode || mode==='local') return;
    if (!aiActive()) {
        deferredTaunt = {event, move, facts, reply};
        return;
    }
    deferredTaunt = null;
    const request = ++tauntRequest;
    const speaker = mode === 'cpu' ? bot.id : 'stockfish';
    const factsText = facts ? insight.promptFacts(facts, reply) : '';
    const {text, examples} = taunts.prompt(speaker, event, offensiveBanter, move, facts, factsText, request+attempt*5);
    pendingTaunts.set(request, {event, move, facts, reply, attempt, examples});
    tauntBridge.reply(request, text);
}
function resumeTaunts() {
    const t = deferredTaunt;
    if (t && aiActive()) requestTaunt(t.event, t.move, t.facts, t.reply);
}
window.localTauntStatus = (state, progress) => {
    tauntState = state;
    tauntProgress = progress;
    updateTauntToggle();
    if (gameResult && ['download-error','load-error','unavailable'].includes(state)) {
        el('result-voice').hidden = true;
    }
    if(state==='installed') {
        aiRetries=0;
        clearTimeout(aiRetryTimer);
        resumeTaunts();
        requestResultTaunt();
    } else if(state==='download-error' && aiRetries<3) {
        clearTimeout(aiRetryTimer);
        aiRetryTimer=setTimeout(()=>{if(tauntState==='download-error'){aiRetries++;tauntBridge.download();}},5000*Math.pow(2,aiRetries));
    }
};
function rememberTaunt(line) {
    if (!line) return;
    recentTaunts.push(line);
    if (recentTaunts.length>32) recentTaunts.shift();
}
window.localTauntReply = (request, text) => {
    if (request === gameResult?.request) {
        if (!aiActive()) return;
        const reply = taunts.resultLine(text, gameResult.event, offensiveBanter, gameResult.prefix, recentTaunts);
        if (reply) {
            rememberTaunt(reply);
            el('result-quote').textContent = '“'+reply+'”';
        }
        else if (gameResult.attempt < 2) requestResultTaunt(gameResult.attempt+1);
        else el('result-voice').hidden = true;
        return;
    }
    const asked = pendingTaunts.get(request);
    pendingTaunts.delete(request);
    if (!asked || request <= shownTaunt || !aiActive()) return;
    const line = taunts.pick(text, {recent:recentTaunts, offensive:offensiveBanter, ...asked});
    if (!line) {
        // One more try with different examples, as long as nothing newer has been asked for.
        // After that, say nothing: silence beats a canned line the player has seen before.
        if (asked.attempt < 1 && request === tauntRequest) {
            requestTaunt(asked.event, asked.move, asked.facts, asked.reply, asked.attempt+1);
        }
        return;
    }
    shownTaunt = request;
    rememberTaunt(line);
    showLine(line, 'Gemma');
};
// Shows an opponent line, tagged with where it came from when that setting is on.
function showLine(line, source) {
    const target = el('move-taunt');
    target.textContent = line ? '“'+line+'”' : '';
    if (line && showSource) {
        const tag = document.createElement('small');
        tag.className = 'line-source';
        tag.textContent = ' · '+source;
        target.appendChild(tag);
    }
}
// The position on screen: the live game, or an earlier one while reviewing.
function positionAt(ply) {
    const replay = new Chess();
    for (const m of game.history({verbose:true}).slice(0, ply)) replay.move({from:m.from, to:m.to, promotion:m.promotion});
    return replay;
}
const shownGame = () => reviewPly===null ? game : positionAt(reviewPly);
function draw() {
    const view = shownGame();
    const last = view.history({verbose:true}).pop();
    let checked = null;
    if (view.in_check()) {
        for (const f of 'abcdefgh') for (let r=1; r<=8; r++) {
            const p = view.get(f+r);
            if (p?.type==='k' && p.color===view.turn()) checked = f+r;
        }
    }
    const board = el('board');
    board.innerHTML = '';
    el('ranks').textContent = '';
    el('files').textContent = '';
    const targets = new Map();
    if (selected && reviewPly===null) {
        for (const move of game.moves({square:selected, verbose:true})) {
            targets.set(move.to, move.captured ? 'capture' : 'legal');
        }
    }
    for (let i=0;i<64;i++) {
        const n = flipped() ? 63-i : i;
        const file=n%8, row=Math.floor(n/8);
        const square='abcdefgh'[file]+(8-row), piece=view.get(square);
        if (i % 8 === 0) {
            const rank = document.createElement('span');
            rank.textContent = square[1];
            el('ranks').appendChild(rank);
        }
        if (i >= 56) {
            const fileLabel = document.createElement('span');
            fileLabel.textContent = square[0];
            el('files').appendChild(fileLabel);
        }
        const button=document.createElement('button');
        button.className=['sq',(file+row)%2?'dark':'',piece?.color==='w'?'white':'',square===selected?'selected':'',
            targets.get(square) || '', last && (square===last.from || square===last.to) ? 'last' : '', square===checked ? 'check' : ''].join(' ');
        if (piece) button.appendChild(pieceArt(piece.type));
        button.setAttribute('aria-label',square+(piece?' '+(piece.color==='w'?'white ':'black ')+({k:'king',q:'queen',r:'rook',b:'bishop',n:'knight',p:'pawn'})[piece.type]:'')+(targets.get(square)==='capture'?' (capture)':''));
        button.onclick=()=>tap(square);
        board.appendChild(button);
    }
    el('hint').disabled=!ready || reviewPly!==null;
    el('keep').hidden=!pending || !ready || reviewPly!==null;
    showHistory();
    showStrip();
    updatePlates();
    updateToolbar();
}
// Player vs Player: a plate for each side, lit up when it is that side's turn.
function updatePlates() {
    const view = shownGame(), local = mode==='local';
    const top = flipped() ? 'w' : 'b';
    [['plate-top', top], ['plate-bottom', top==='w' ? 'b' : 'w']].forEach(([id, color]) => {
        const plate = el(id);
        plate.hidden = !local;
        if (!local) return;
        const over = view.game_over(), toMove = view.turn()===color && !over;
        let state = toMove ? (view.in_check() ? 'Your turn · Check!' : 'Your turn') : '';
        if (view.in_checkmate()) state = view.turn()===color ? 'Checkmated' : 'Wins!';
        else if (over) state = 'Draw';
        plate.dataset.color = color;
        plate.querySelector('.plate-piece').textContent = color==='w' ? '♔' : '♚';
        plate.querySelector('.plate-name').textContent = color==='w' ? 'White' : 'Black';
        plate.querySelector('.plate-state').textContent = state;
        plate.classList.toggle('active', toMove || (view.in_checkmate() && view.turn()!==color));
        plate.classList.toggle('in-check', toMove && view.in_check());
    });
}
function uci(m) { return m.from+m.to+(m.promotion||''); }
function object(move) {return {from:move.slice(0,2),to:move.slice(2,4),promotion:move[4]};}
function search(limit='', go=ANALYSIS_SEARCH) {
    const engine = worker;
    return new Promise(resolve => {
        let score, mate = null, pv = null;
        engine.onmessage = ({data}) => {
            const pvMatch = String(data).match(/ pv (.+)$/);
            if (pvMatch) pv = pvMatch[1].trim().split(/\s+/); // the engine's predicted line of best play
            const match = String(data).match(/ score (cp|mate) (-?\d+)/);
            if (match) {
                const value = Number(match[2]);
                mate = match[1]==='mate' ? value : null;
                score = mate===null ? value : (mate>0 ? 1 : -1)*(mateValue-Math.abs(mate));
            }
            if (String(data).startsWith('bestmove ')) resolve({move:data.split(' ')[1], score, mate, pv});
        };
        engine.postMessage('position startpos moves '+game.history({verbose:true}).map(uci).join(' '));
        engine.postMessage('go '+go+(limit?' searchmoves '+limit:''));
    });
}
function showPositionTaunt(event, move=null) {
    clearTaunts();
    if (mode==='local' || !aiActive()) return;
    const line = taunts.fallback(event, move, offensiveBanter, recentTaunts);
    rememberTaunt(line);
    showLine(line, 'stock line');
}
function dismissResult() {
    if (el('game-result').open) el('game-result').close();
    gameResult = null;
}
function requestResultTaunt(attempt=0) {
    if (!gameResult?.event || !el('game-result').open || !aiActive()) return;
    if (gameResult.request && !attempt) return;
    gameResult.attempt = attempt;
    gameResult.prefix = taunts.resultPrefix(gameResult.event, offensiveBanter, attempt);
    gameResult.request = ++tauntRequest;
    el('result-voice').hidden = false;
    el('result-quote').textContent = 'Writing a closing line…';
    const speaker = mode==='cpu' ? bot.id : 'stockfish';
    tauntBridge.reply(gameResult.request, taunts.resultPrompt(speaker, gameResult.event, offensiveBanter, gameResult.closingMove, attempt, gameResult.prefix));
}
function openGameResult(title, detail, event) {
    if (!el('lobby').hidden || el('game-result').open) return;
    const moves = game.history({verbose:true});
    gameResult = {event:mode==='local' ? null : event, closingMove:taunts.moveDetails(moves[moves.length-1]), request:0, attempt:0};
    el('result-avatar').hidden = mode==='local';
    updateOpponentAvatar('result-avatar', 'result-face');
    el('result-title').textContent = title;
    el('result-detail').textContent = detail;
    el('result-detail').hidden = !detail;
    el('result-speaker').textContent = mode==='local' ? '' : opponent();
    el('result-voice').hidden = true;
    el('result-quote').textContent = '';
    el('game-result').showModal();
    if (!resultSaved && mode==='cpu') {
        resultSaved = true;
        const r = record(bot.id);
        r[event==='win' ? 'l' : event==='loss' ? 'w' : 'd']++; // 'win' means the opponent won
        try { localStorage.setItem('record-'+bot.id, JSON.stringify(r)); } catch {}
        updateRecords();
    }
    requestResultTaunt();
}
// Wins, draws and losses against each opponent, kept on this device.
function record(id) {
    try { return JSON.parse(localStorage.getItem('record-'+id)) || {w:0, d:0, l:0}; }
    catch { return {w:0, d:0, l:0}; }
}
function updateRecords() {
    BOTS.forEach(b => {
        const r = record(b.id), node = document.querySelector('[data-bot="'+b.id+'"] .bot-record');
        if (node) node.textContent = r.w+r.d+r.l ? 'You: '+r.w+' won · '+r.d+' drawn · '+r.l+' lost' : '';
    });
}
// The coach's verdict on one of the player's moves, for review and the move list.
function noteFor(verdict, f) {
    if (verdict==='big blunder' || verdict==='blunder') {
        return {mark:verdict==='big blunder' ? '??' : '?', text:(verdict==='big blunder' ? 'Blunder. ' : 'Mistake. ')+insight.coachText(f)};
    }
    if (verdict==='good move') {
        return f.topChoice ? {mark:'!', text:f.san+' was the best move.'}
            : {mark:'', text:f.san+' is a good move.'+(f.bestSan ? ' The engine slightly preferred '+f.bestSan+'.' : '')};
    }
    if (verdict==='move') return {mark:'?!', text:f.san+' is a small inaccuracy.'+(f.bestSan ? ' '+f.bestSan+' was better.' : '')};
    return {mark:'', text:f.san+' was the only move.'};
}
function recordNote(ply, note) {
    notes.length = ply;
    notes[ply] = note;
}
// Review: step through the game with the coach's notes. The live game carries on underneath.
function enterReview(ply) {
    const moves = game.history();
    if (!moves.length) return;
    if (reviewPly===null) liveStatus = [el('status').textContent, el('note').textContent];
    reviewPly = Math.max(0, Math.min(moves.length, ply));
    selected = null;
    dismissResult();
    el('review-bar').hidden = false;
    el('review-count').textContent = reviewPly+' / '+moves.length;
    el('review-prev').disabled = el('review-first').disabled = reviewPly===0;
    el('review-next').disabled = el('review-last').disabled = reviewPly===moves.length;
    const i = reviewPly-1, white = i%2===0;
    const title = reviewPly ? Math.floor(i/2+1)+(white ? '. ' : '… ')+moves[i]+mark(i) : 'Starting position';
    const mine = mode!=='local' && (white ? 'w' : 'b')===human;
    const note = !reviewPly ? '' : notes[i]?.text || (mode==='local' ? '' : mine ? 'No notes for this move.' : opponent()+'’s move.');
    message(title, note, false);
    draw();
}
function exitReview() {
    if (reviewPly===null) return;
    reviewPly = null;
    el('review-bar').hidden = true;
    if (liveStatus) message(...liveStatus);
    draw();
}
function firstMistake() {
    const i = notes.findIndex((n, k) => n && /\?/.test(n.mark) && k < game.history().length);
    return i < 0 ? 1 : i+1;
}
function ended() {
    if (!game.game_over()) return false;
    ready = false;
    selected = pending = promotionPending = null;
    el('promotion-modal').hidden = true;
    const checkmate = game.in_checkmate();
    const botWon = checkmate && game.turn()===human;
    let title, detail = '';
    finalScore = checkmate ? (game.turn()==='w' ? '0–1' : '1–0') : '½–½';
    if (checkmate) {
        setEvaluation({score:-mateValue, mate:0});
        const winner = mode==='local' ? (game.turn()==='w'?'Black':'White') : botWon ? opponent() : 'You';
        title = winner+(winner==='You' ? ' win by checkmate' : ' wins by checkmate');
    } else {
        setEvaluation({score:0});
        title = 'Draw';
        detail = game.in_stalemate() ? 'Stalemate.' :
            game.in_threefold_repetition() ? 'The position repeated three times.' :
            game.insufficient_material() ? 'Insufficient material.' : 'Fifty moves without a pawn move or capture.';
    }
    message(title, detail || 'Game over.');
    clearTaunts();
    draw();
    openGameResult(title, detail, checkmate ? (botWon?'win':'loss') : 'draw');
    return true;
}
async function turn({move, comment, facts} = {}) {
    const token = generation;
    ready = false;
    selected = pending = null;
    if (ended()) return;
    draw();
    if (mode==='local') {
        human = game.turn();
        ready = true;
        message((human==='w'?'White':'Black')+' to move', game.in_check()?'Your king is in check.':'Pass the phone to the next player.');
        return;
    }
    let opponentMove = null;
    if (game.turn()!==human) {
        message(opponent()+' is thinking…');
        try {
            const reply = usesMaia() ? await askMaia() : await search('', mode==='cpu' ? OPPONENT_SEARCH : ANALYSIS_SEARCH);
            if (token!==generation) return;
            if (!reply?.move) throw new Error('No legal move received');
            opponentMove = game.move(object(reply.move));
            if (!opponentMove) throw new Error('No legal move received');
        } catch (e) {
            if (token===generation) {
                message(opponent()+' is unavailable','Tap New game to try again. ('+e.message+')');
                draw();
            }
            return;
        }
        if (ended()) return;
        draw();
    }
    message('Checking the position…');
    const analysis = await search();
    if (token!==generation) return;
    best = analysis;
    setEvaluation(best);
    ready = true;
    const legal = game.moves({verbose:true});
    const onlyMove = legal.length===1 ? legal[0] : null;
    const mate = best.mate < 0 ? opponent()+' has mate in '+Math.abs(best.mate)+'.' : '';
    const instruction = 'You play '+(human==='w'?'White':'Black')+'. Tap a piece, then its destination.';
    if (onlyMove) message('Only legal move', onlyMove.san+' is your only legal move. '+(mate||'Play it to continue.'));
    else if (mate) message('Forced mate against you', mate+' The game is still in play.');
    else if (facts && (comment==='blunder' || comment==='big blunder')) {
        // Say what went wrong in plain words, so the lesson doesn't depend on the dialogue.
        message(game.in_check()?'You’re in check':'Your move', insight.coachText(facts, opponentMove));
        const i = game.history().length-(opponentMove ? 2 : 1);
        if (notes[i]) notes[i].text = (comment==='big blunder' ? 'Blunder. ' : 'Mistake. ')+insight.coachText(facts, opponentMove);
    }
    else message(game.in_check()?'You’re in check':'Your move', instruction);
    draw();

    if (mate || onlyMove) {
        greeted = true;
        showPositionTaunt(mate ? 'forced loss' : 'forced move', taunts.moveDetails(onlyMove));
    } else if (comment) {
        greeted = true;
        if (comment==='forced loss' || comment==='forced move') {
            clearTaunts(); // nothing to say about a move that was the only one
        } else {
            requestTaunt(comment, taunts.moveDetails(move), facts, opponentMove);
        }
    } else if (!greeted) {
        greeted = true;
        requestTaunt('greeting');
    }
}
async function tap(square) {
    if(!ready || reviewPly!==null)return;
    if(game.get(square)?.color===human){selected=selected===square?null:square;draw();return;}
    if(!selected)return;
    const options=game.moves({square:selected,verbose:true}).filter(m=>m.to===square);
    if(options.some(m=>m.promotion)) {promotionPending={from:selected,to:square};el('promotion-modal').hidden=false;return;}
    if (options[0]) await playMove(options[0]);
}
async function playMove(move) {
    if (!ready || game.game_over()) return;
    if (mode==='local') {
        redoStack = [];
        game.move(move);
        turn();
        return;
    }
    const forced = game.moves().length===1;
    const token = generation;
    selected = pending = null;
    ready = false;
    draw();
    message(mode==='cpu'?'Evaluating your move…':'Checking your move…');
    const fen = game.fen();
    const result = uci(move)===best.move ? best : await search(uci(move));
    if (token!==generation) return;
    const comment = taunts.classify(best, result, forced);
    const facts = insight.analyse({Chess, fen, move, verdict:comment, best, played:result});
    const note = noteFor(comment, facts);
    if (mode==='train' && !forced && (comment==='blunder' || comment==='big blunder')) {
        pending = move;
        pendingNote = note;
        ready = true;
        setEvaluation(result);
        message('Try another move', insight.coachText(facts)+' Try again, or play it to see the reply.');
        draw();
        greeted = true;
        requestTaunt(comment, taunts.moveDetails(move), facts);
        return;
    }
    redoStack = [];
    recordNote(game.history().length, note);
    turn({move:game.move(move), comment, facts});
}
function start() {
    dismissResult();
    promotionPending = null;
    el('promotion-modal').hidden = true;
    resetTaunts();
    generation++;
    worker?.terminate();
    worker = null;
    game.reset();
    redoStack = [];
    boardFlipped = false;
    lastEvaluation = null;
    ready = false;
    pending = selected = null;
    openingPlies = 0;
    notes.length = 0;
    finalScore = null;
    resultSaved = false;
    reviewPly = null;
    el('review-bar').hidden = true;
    human = mode==='train' && Math.random()<0.5 ? 'b' : 'w';
    el('hint').hidden = mode!=='train';
    if (mode==='local') {
        turn();
        return;
    }
    if (mode==='train') {
        const choices = openings.filter(o => o!==previousOpening);
        previousOpening = choices[Math.floor(Math.random()*choices.length)];
        previousOpening.forEach(m => game.move(m));
        openingPlies = previousOpening.length;
    }
    draw();
    message('Starting engine…');
    const token = generation;
    worker = startEngine(() => {
        if (token!==generation) return;
        if (!usesMaia()) {
            turn();
            return;
        }
        message('Waking up '+bot.name+'…');
        maiaRequest({warmup:true}).then(
            () => { if (token===generation) turn(); },
            e => {
                if (token!==generation) return;
                message(bot.name+' is unavailable', e.message);
                draw();
            });
    });
}
document.querySelectorAll('[data-promotion]').forEach(button => button.onclick = () => {
    const position = promotionPending;
    promotionPending = null;
    el('promotion-modal').hidden = true;
    if (!position || !ready) return;
    const move = game.moves({square:position.from, verbose:true}).find(candidate =>
        candidate.to === position.to && candidate.promotion === button.dataset.promotion);
    if (move) playMove(move);
});
el('promotion-cancel').onclick=()=>{promotionPending=null;el('promotion-modal').hidden=true;draw();};
el('keep').onclick=()=>{if(ready&&pending){redoStack=[];if(pendingNote)recordNote(game.history().length,pendingNote);game.move(pending);turn();}};
el('hint').onclick=()=>{if(ready){selected=best.move.slice(0,2);message('Look at '+selected,'Try moving this piece to '+best.move.slice(2,4)+'.');draw();}};
el('fresh').onclick=start;
el('rematch-yes').onclick=start;
el('rematch-no').onclick=dismissResult;
el('game-result').addEventListener('cancel', event => {
    event.preventDefault();
    dismissResult();
});
el('flip').onclick=()=>{boardFlipped=!boardFlipped;draw();};
el('toggle-taunts').onclick=()=>{
    if(tauntState==='missing' || tauntState==='download-error'){downloadModel();return;}
    if(tauntState==='load-error'){tauntBridge.enable(false);tauntState='installed';updateTauntToggle();if(ended()) return;if(deferredTaunt) resumeTaunts(); else requestTaunt('greeting');}
};
// Undo and Redo work in steps: one step is everything Undo removed at once.
el('undo').onclick = () => {
    const count = pliesToUndo();
    if (!count) return;
    const step = [];
    for (let i=0; i<count; i++) step.unshift(game.undo());
    redoStack.push(step);
    afterManualEdit();
};
el('redo').onclick = () => {
    const step = redoStack.pop();
    if (!step) return;
    for (const move of step) game.move({from:move.from, to:move.to, promotion:move.promotion});
    afterManualEdit();
};
window.pgnExportResult=(ok,note)=>message(ok?'PGN exported':'PGN not saved',note);
el('export').onclick=()=>{const pgn=game.pgn();if(!game.history().length){message('Nothing to export','Play a move first.');return;}if(window.AndroidPgn&&typeof window.AndroidPgn.savePgn==='function'){window.AndroidPgn.savePgn(pgn);return;}message('Export unavailable','Android file saving is not available in this environment.');};
function picker(show) {
    document.querySelector('#lobby nav').hidden=show;
    el('bot-picker').hidden=!show;
}
function updateOpponentAvatar(avatarId, faceId) {
    const face = mode==='cpu' ? bot.face : '';
    el(faceId).textContent = face;
    el(avatarId).classList.toggle('bot-face', !!face);
}
function showOpponent() {
    document.querySelector('.sender').textContent = mode==='local' ? 'Game' : opponent();
    updateOpponentAvatar('match-avatar', 'avatar-face');
}
function screen(menu) {
    el('lobby').hidden=!menu;
    if(menu) {dismissResult();picker(false);exitReview();updateRecords();}
    el('match').hidden=menu;
    el('resume').hidden=!mode || game.game_over();
    if(menu) resetTaunts();
    updateTauntToggle();
    if(!menu) resumeTaunts();
    document.dispatchEvent(new Event('screenchange'));
    window.scrollTo(0,0);
}
function begin(newMode, title, tagline) {
    mode=newMode;
    el('match').classList.toggle('local', mode==='local');
    el('mode-title').textContent=title;
    el('mode-tagline').textContent=tagline;
    showOpponent();
    screen(false);
    start();
}
document.querySelectorAll('[data-mode]').forEach(button=>{
    button.onclick=()=>{
        if(button.dataset.mode==='cpu'){picker(true);window.scrollTo(0,0);return;}
        begin(button.dataset.mode, button.querySelector('b').textContent, button.dataset.mode==='train'?'PRACTISE · LEARN · IMPROVE':'LOCAL · PASS AND PLAY');
    };
});
BOTS.forEach(b=>{
    const button=document.createElement('button');
    button.type='button';
    button.className='bot-card';
    button.dataset.bot=b.id;
    const face=document.createElement('span');
    face.className='bot-avatar'+(b.face?'':' engine');
    face.setAttribute('aria-hidden','true');
    face.textContent=b.face;
    const copy=document.createElement('span');
    copy.className='mode-copy';
    const name=document.createElement('b');
    name.textContent=b.name;
    const blurb=document.createElement('span');
    blurb.textContent=b.blurb+' · ';
    const rating=document.createElement('span');
    rating.className='bot-rating';
    rating.textContent=b.rating;
    blurb.appendChild(rating);
    const standing=document.createElement('span');
    standing.className='bot-record';
    copy.append(name, blurb, standing);
    const level=document.createElement('span');
    level.className='bot-level level-'+b.id;
    level.textContent=b.level;
    button.append(face, copy, level);
    button.onclick=()=>{bot=b;begin('cpu','vs '+b.name, b.level.toUpperCase()+' · '+b.rating.toUpperCase());};
    el('bot-list').appendChild(button);
});
el('bots-back').onclick=()=>picker(false);
updateRecords();
el('review').onclick = () => enterReview(reviewPly===null ? firstMistake() : reviewPly);
el('rematch-review').onclick = () => enterReview(firstMistake());
el('review-first').onclick = () => enterReview(0);
el('review-prev').onclick = () => enterReview(reviewPly-1);
el('review-next').onclick = () => enterReview(reviewPly+1);
el('review-last').onclick = () => enterReview(game.history().length);
el('review-exit').onclick = exitReview;
el('toggle-eval').onclick = () => {
    showEval = !showEval;
    try { localStorage.setItem('showEval', String(showEval)); } catch {}
    updateEvaluation();
};
el('resume').onclick=()=>screen(false);
el('menu').onclick=()=>screen(true);

let showSource = localStorage.getItem('showLineSource') === 'true';
function updateSourceSetting() {
    const button = el('line-source');
    button.textContent = 'Show where lines come from: '+(showSource ? 'On' : 'Off');
    button.setAttribute('aria-pressed', String(showSource));
}
el('line-source').onclick = () => {
    showSource = !showSource;
    localStorage.setItem('showLineSource', String(showSource));
    updateSourceSetting();
};
updateSourceSetting();
function updateBanterSetting(){const button=el('offensive-banter');button.textContent='Offensive mode: '+(offensiveBanter?'On':'Off');button.setAttribute('aria-pressed',String(offensiveBanter));}
el('offensive-banter').onclick=()=>{offensiveBanter=!offensiveBanter;localStorage.setItem('offensiveBanter',String(offensiveBanter));clearTaunts();updateBanterSetting();};
updateBanterSetting();
// Begin the one-time model installation on application launch.
updateTauntToggle();

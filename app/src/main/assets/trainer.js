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
        [String(i/2+1)+'.',moves[i],moves[i+1]||''].forEach((value,j)=>{
            const cell=document.createElement('span');
            if(j===0)cell.className='move-number';
            cell.textContent=value;
            row.appendChild(cell);
        });
        list.appendChild(row);
    }
    list.scrollTop=list.scrollHeight;
}
const openings = [['e4','e5'],['e4','c5'],['d4','d5'],['e4','c6'],['Nf3','d5'],['c4','e5'],['d4','Nf6'],['e4','e6']];
let mode;
let worker, generation = 0, human, selected, pending, best, ready, previousOpening;
let bot = BOTS[BOTS.length-1], maia, maiaId = 0;
let boardFlipped=false, redoStack=[], lastEvaluation=null, promotionPending=null;
const tauntBridge = window.AndroidTaunts;
let tauntState = tauntBridge?.state() || 'unavailable';
let tauntProgress = 0;
let deferredTaunt = '', aiRetryTimer = null, aiRetries = 0;
let tauntRequest = 0;
let offensiveBanter = localStorage.getItem('offensiveBanter') === 'true';
let lastTaunt = '', shownTaunt = 0, tauntFloor = 0, greeted = false;
function resetTaunts(){greeted=false;tauntFloor=++tauntRequest;shownTaunt=tauntFloor;lastTaunt='';deferredTaunt='';el('move-taunt').textContent='';}
const describeMove=m=>{if(m.captured)return 'This move captures a '+({p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen'})[m.captured]+'.';if(m.san.includes('+'))return 'This move gives check.';if(m.san.includes('#'))return 'This move delivers checkmate.';return 'This move worsens your position. Look for undefended pieces, checks and captures before deciding.';};
function updateEvaluation(){const panel=el('eval-panel');panel.hidden=mode==='local';if(panel.hidden)return;const score=lastEvaluation;el('eval-score').textContent=Number.isFinite(score)?(score>=0?'+':'')+(score/100).toFixed(1):'—';el('eval-fill').style.width=Number.isFinite(score)?(50+50*Math.tanh(score/500))+'%':'50%';}
function updateToolbar(){el('undo').disabled=!game.history().length;el('redo').disabled=!redoStack.length;updateEvaluation();}
function afterManualEdit(){resetTaunts();if(mode==='local')human=game.turn();generation++;worker?.terminate();worker=null;selected=null;pending=null;ready=true;lastEvaluation=null;draw();message('Board updated','Continue playing from this position.');if(mode==='train'||mode==='cpu'){ready=false;worker=new Worker('stockfish.js');worker.onmessage=({data})=>{if(data==='uciok'){worker.postMessage('isready');}if(data==='readyok')turn();};worker.postMessage('uci');}}

const usesMaia = () => mode==='cpu' && bot.engine==='maia';
const opponent = () => mode==='cpu' ? bot.name : 'Stockfish';
const wait = ms => new Promise(resolve=>setTimeout(resolve, ms));
// Maia-3 runs in its own worker that stays loaded between games (the model is ~22 MB).
function maiaRequest(payload) {
    if (!maia) maia = new Worker('maia.js');
    const engine = maia, id = ++maiaId;
    return new Promise((resolve, reject) => {
        engine.onmessage = ({data}) => { if (data.id !== id) return; data.error ? reject(new Error(data.error)) : resolve(data); };
        engine.onerror = e => { e.preventDefault?.(); maia = null; engine.terminate(); reject(new Error(e.message || 'Maia worker failed')); };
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
function message(title, note='') {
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
    refreshModelControls();
    const active=aiActive();
    button.hidden=!mode || mode==='local' || tauntState==='installed';
    button.disabled=tauntState!=='download-error' && tauntState!=='load-error';
    button.removeAttribute('aria-pressed');
    button.textContent=({missing:'Preparing local AI (under 1 GB)…',downloading:'Downloading local AI… '+tauntProgress+'%', 'download-error':'AI download failed · retry','load-error':'AI failed to load · retry', unavailable:'Local AI unavailable on this device',installed:''})[tauntState];
    tauntBridge?.enable(active);
    if (tauntState==='missing') tauntBridge?.download();
}
function requestTaunt(facts) {
    if (!facts || !mode || mode==='local') return;
    if (!aiActive()) {deferredTaunt=facts;return;}
    deferredTaunt='';
    tauntBridge.reply(++tauntRequest, taunts.prompt(mode === 'cpu' ? bot.id : 'stockfish', facts, offensiveBanter, lastTaunt, (tauntBridge.selectedModel?.()||'standard').startsWith('llama')?'llama':'gemma'));
}
window.localTauntStatus = (state, progress) => {
    tauntState = state;
    tauntProgress = progress;
    updateTauntToggle();
    if(state==='installed') {
        aiRetries=0;
        clearTimeout(aiRetryTimer);
        if(deferredTaunt && aiActive()) requestTaunt(deferredTaunt);
    } else if(state==='download-error' && aiRetries<3) {
        clearTimeout(aiRetryTimer);
        aiRetryTimer=setTimeout(()=>{if(tauntState==='download-error'){aiRetries++;tauntBridge.download();}},5000*Math.pow(2,aiRetries));
    }
};
window.localTauntReply = (request, text) => {
    if (request <= tauntFloor || request <= shownTaunt || !aiActive()) return;
    const line = taunts.line(text,lastTaunt);
    if (line) {shownTaunt=request;lastTaunt=line;el('move-taunt').textContent = '“' + line + '”';}
};
function draw() {
    const board = el('board');
    board.innerHTML = '';
    el('ranks').textContent = '';
    el('files').textContent = '';
    const targets = new Map();
    if (selected) {
        for (const move of game.moves({square:selected, verbose:true})) {
            targets.set(move.to, move.captured ? 'capture' : 'legal');
        }
    }
    for (let i=0;i<64;i++) {
        const n = (boardFlipped !== (mode!=='local' && human==='b')) ? 63-i : i;
        const file=n%8, row=Math.floor(n/8);
        const square='abcdefgh'[file]+(8-row), piece=game.get(square);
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
        button.className=['sq',(file+row)%2?'dark':'',piece?.color==='w'?'white':'',square===selected?'selected':'',targets.get(square) || ''].join(' ');
        if (piece) button.appendChild(pieceArt(piece.type));
        button.setAttribute('aria-label',square+(piece?' '+(piece.color==='w'?'white ':'black ')+({k:'king',q:'queen',r:'rook',b:'bishop',n:'knight',p:'pawn'})[piece.type]:'')+(targets.get(square)==='capture'?' (capture)':''));
        button.onclick=()=>tap(square);
        board.appendChild(button);
    }
    el('hint').disabled=!ready;
    el('keep').hidden=!pending || !ready;
    showHistory();
    updateToolbar();
}
function uci(m) { return m.from+m.to+(m.promotion||''); }
function object(move) {return {from:move.slice(0,2),to:move.slice(2,4),promotion:move[4]};}
function search(limit='') {
    const engine=worker;
    return new Promise(resolve=>{
        let score;
        engine.onmessage=({data})=>{
            const match=String(data).match(/ score (cp|mate) (-?\d+)/);
            if(match) score=match[1]==='cp'?Number(match[2]):Math.sign(Number(match[2]))*(30000-Math.abs(Number(match[2])));
            if(String(data).startsWith('bestmove ')){lastEvaluation=game.turn()==='w'?score:-score;updateEvaluation();resolve({move:data.split(' ')[1],score});}
        };
        engine.postMessage('position startpos moves '+game.history({verbose:true}).map(uci).join(' '));
        engine.postMessage('go depth 8'+(limit?' searchmoves '+limit:''));
    });
}
function ended() {
    if (!game.game_over()) return false;
    ready=false;
    const botWon = game.in_checkmate() && game.turn()===human;
    message(game.in_checkmate()?(mode==='local'?(game.turn()==='w'?'Black wins by checkmate':'White wins by checkmate'):botWon?opponent()+' wins by checkmate':'You won by checkmate'):'Draw',
        mode==='cpu' && game.in_checkmate() ? 'Tap New game to play again.' :
        game.in_threefold_repetition()?'The position repeated three times.':game.in_stalemate()?'Stalemate.':game.insufficient_material()?'Insufficient material.':'Start a new game to train again.');
    draw();
    requestTaunt(game.in_checkmate()?(botWon?'win':'loss'):'draw');
    return true;
}
async function turn({playerMove, comment=''} = {}) {
    const token=generation;
    ready=false; selected=null; pending=null; draw();
    if(ended()) return;
    if(mode==='local') human=game.turn();
    if(game.turn()!==human) {
        message(opponent()+' is thinking…');
        let reply;
        try { reply = usesMaia() ? await askMaia() : await search(); }
        catch (e) { if(token===generation){ready=false;message(opponent()+' is unavailable','Tap New game to try again. ('+e.message+')');draw();} return; }
        if(token!==generation) return;
        const opponentMove = game.move(object(reply.move));
        draw();
        if(ended()) return;
    }
    if(mode==='train') {
        message('Checking the position…');
        best=await search();
    }
    if(token!==generation) return;
    ready=true;
    if(mode==='local') message((human==='w'?'White':'Black')+' to move',game.in_check()?'Your king is in check.':'Pass the phone to the next player.');
    else message(game.in_check()?'You’re in check':'Your move', 'You play '+(human==='w'?'White':'Black')+'. Tap a piece, then its destination.');
    draw();
    if(comment){greeted=true;requestTaunt(comment);}else if(!greeted){greeted=true;requestTaunt('greeting');}
}
async function tap(square) {
    if(!ready)return;
    if(game.get(square)?.color===human){selected=selected===square?null:square;draw();return;}
    if(!selected)return;
    const options=game.moves({square:selected,verbose:true}).filter(m=>m.to===square);
    if(options.some(m=>m.promotion)) {promotionPending={from:selected,to:square};el('promotion-modal').hidden=false;return;}
    if (options[0]) await playMove(options[0]);
}
async function playMove(move) {
    if(mode==='local'){redoStack=[];turn({playerMove:game.move(move)});return;}
    if(mode==='cpu'){
        const token=generation;
        ready=false;selected=null;draw();
        message('Evaluating your move…');
        const preferred=await search();
        if(token!==generation)return;
        const played=uci(move)===preferred.move?preferred:await search(uci(move));
        if(token!==generation)return;
        const facts=taunts.train(move,preferred,played);
        redoStack=[];
        const actual=game.move(move);
        turn({playerMove:actual,comment:facts});
        return;
    }
    selected=null; pending=null;ready=false;draw();
    const token=generation;
    message('Checking your move…');
    const result=uci(move)===best.move?best:await search(uci(move));
    if(token!==generation)return;
    const comment = taunts.train(move, best, result);
    if(best.score-result.score>=100){
        pending=move; ready=true;
        message('Try another move',move.san+' gives up about '+(Math.abs(best.score)>20000||Math.abs(result.score)>20000?'a forced mate sequence.':((best.score-result.score)/100).toFixed(1)+' pawns of evaluation.')+' '+describeMove(move)+' Try again or play it to see the reply.');
        draw();
        requestTaunt(comment);
        return;
    }
    redoStack=[];game.move(move);turn({comment});
}
function start(){
    promotionPending=null;el('promotion-modal').hidden=true;
    resetTaunts(); generation++; worker?.terminate(); worker=null;
    game.reset(); redoStack=[];boardFlipped=false;lastEvaluation=null;ready=false;pending=null;selected=null;
    human=mode==='train' && Math.random()<0.5?'b':'w';
    el('hint').hidden=mode!=='train';
    if(mode==='local'){turn();return;}
    worker=new Worker('stockfish.js');
    if(mode==='train'){
    const choices=openings.filter(o=>o!==previousOpening);
    previousOpening=choices[Math.floor(Math.random()*choices.length)];
    previousOpening.forEach(m=>game.move(m));
    }
    draw();message('Starting engine…');
    worker.onerror=()=>{ready=false;message('Engine unavailable','Tap New game to restart.');draw();};
    worker.onmessage=({data})=>{if(data==='uciok'){worker.postMessage('setoption name Hash value 8');worker.postMessage('isready');}if(data==='readyok'){const token=generation;if(usesMaia()){message('Waking up '+bot.name+'…');maiaRequest({warmup:true}).then(()=>{if(token===generation)turn();},e=>{if(token===generation){message(bot.name+' is unavailable',e.message);draw();}});}else turn();}};
    worker.postMessage('uci');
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
el('keep').onclick=()=>{if(ready&&pending){redoStack=[];game.move(pending);turn();}};
el('hint').onclick=()=>{if(ready){selected=best.move.slice(0,2);message('Look at '+selected,'Try moving this piece to '+best.move.slice(2,4)+'.');draw();}};
el('fresh').onclick=start;
el('flip').onclick=()=>{boardFlipped=!boardFlipped;draw();};
el('toggle-taunts').onclick=()=>{
    if(tauntState==='download-error'){clearTimeout(aiRetryTimer);aiRetries=0;tauntBridge.download();}
    if(tauntState==='load-error'){tauntBridge.enable(false);tauntState='installed';updateTauntToggle();requestTaunt(deferredTaunt||'greeting');}
};
el('undo').onclick=()=>{if(!game.history().length)return;const move=game.undo();if(move)redoStack.push(move);afterManualEdit();};
el('redo').onclick=()=>{const move=redoStack.pop();if(!move)return;game.move({from:move.from,to:move.to,promotion:move.promotion});afterManualEdit();};
window.pgnExportResult=(ok,note)=>message(ok?'PGN exported':'PGN not saved',note);
el('export').onclick=()=>{const pgn=game.pgn();if(!game.history().length){message('Nothing to export','Play a move first.');return;}if(window.AndroidPgn&&typeof window.AndroidPgn.savePgn==='function'){window.AndroidPgn.savePgn(pgn);return;}message('Export unavailable','Android file saving is not available in this environment.');};
function picker(show) {
    document.querySelector('#lobby nav').hidden=show;
    el('bot-picker').hidden=!show;
}
function showOpponent() {
    const face=mode==='cpu'?bot.face:'';
    document.querySelector('.sender').textContent=mode==='local'?'Game':opponent();
    el('avatar-face').textContent=face;
    document.querySelector('#match .avatar').classList.toggle('bot-face', !!face);
}
function screen(menu) {
    el('lobby').hidden=!menu;
    if(menu) picker(false);
    el('match').hidden=menu;
    el('resume').hidden=!mode || game.game_over();
    if(menu) resetTaunts();
    updateTauntToggle();
    if(!menu && deferredTaunt && aiActive()) requestTaunt(deferredTaunt);
    document.dispatchEvent(new Event('screenchange'));
    window.scrollTo(0,0);
}
function begin(newMode, title, tagline) {
    mode=newMode;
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
    blurb.textContent=b.blurb+' · '+b.rating;
    copy.append(name, blurb);
    const level=document.createElement('span');
    level.className='bot-level level-'+b.id;
    level.textContent=b.level;
    button.append(face, copy, level);
    button.onclick=()=>{bot=b;begin('cpu','vs '+b.name, b.level.toUpperCase()+' · '+b.rating.toUpperCase());};
    el('bot-list').appendChild(button);
});
el('bots-back').onclick=()=>picker(false);
el('resume').onclick=()=>screen(false);
el('menu').onclick=()=>screen(true);

function updateBanterSetting(){const button=el('offensive-banter');button.textContent='Offensive mode: '+(offensiveBanter?'On':'Off');button.setAttribute('aria-pressed',String(offensiveBanter));}
el('offensive-banter').onclick=()=>{offensiveBanter=!offensiveBanter;localStorage.setItem('offensiveBanter',String(offensiveBanter));tauntFloor=++tauntRequest;shownTaunt=tauntFloor;lastTaunt='';deferredTaunt='';el('move-taunt').textContent='';updateBanterSetting();};
updateBanterSetting();
const modelPicker=el('dialogue-model');
modelPicker.value=tauntBridge?.selectedModel?.()||'standard';
function refreshModelControls(){
    const id=el('dialogue-model').value, selected=tauntBridge?.selectedModel?.()||'standard';
    const busy=tauntState==='downloading', installed=tauntBridge?.installed?.(id)||false;
    el('use-model').disabled=!tauntBridge?.selectModel||busy||id===selected;
    el('delete-model').disabled=!tauntBridge?.deleteModel||busy||!installed||id===selected;
    el('model-info').textContent='Active: '+Array.from(el('dialogue-model').options).find(o=>o.value===selected)?.textContent+' · '+(installed?'Downloaded':'Not downloaded')+(busy?' · Downloading '+tauntProgress+'%':'');
}
modelPicker.onchange=refreshModelControls;
el('use-model').onclick=()=>{if(!tauntBridge?.selectModel)return;resetTaunts();clearTimeout(aiRetryTimer);aiRetries=0;deferredTaunt='greeting';greeted=true;tauntBridge.selectModel(modelPicker.value);};
el('delete-model').onclick=()=>tauntBridge?.deleteModel?.(modelPicker.value);
// Begin the one-time model installation on application launch.
updateTauntToggle();

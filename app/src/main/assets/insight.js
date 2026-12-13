'use strict';
// Turns Stockfish's analysis of a move into plain facts: what the move actually did.
// They are worked out by replaying the engine's predicted line of best play (its
// principal variation, "PV") with chess.js. The coach shows these facts to the player,
// and the dialogue model is told them as true, so it never has to judge a position itself.
const insight = (() => {
    const VALUE = {p:1, n:3, b:3, r:5, q:9, k:0};
    const NAME = {p:'pawn', n:'knight', b:'bishop', r:'rook', q:'queen', k:'king'};
    const LOOKAHEAD = 7; // the player’s move and the next six half-moves of the engine’s line

    const uci = m => m.from+m.to+(m.promotion || '');
    const object = u => ({from:u.slice(0, 2), to:u.slice(2, 4), promotion:u[4]});
    // Full moves until the capture at this half-move of the line (half-move 0 is the player's move).
    const movesUntil = ply => Math.floor(ply/2)+1;

    function sanOf(Chess, fen, move) {
        if (!move) return null;
        const board = new Chess(fen);
        return board.move(object(move))?.san || null;
    }

    // Chess: the chess.js constructor. fen: the position before the player's move.
    // move: the player's move (chess.js verbose move). verdict: taunts.classify's label.
    // best: the engine's result for the position, played: its result with the player's move
    // searched; both {move, score, mate, pv}.
    function analyse({Chess, fen, move, verdict, best, played}) {
        const facts = {
            verdict, san:move.san, piece:NAME[move.piece], captured:NAME[move.captured] || null,
            topChoice:best?.move === uci(move), bestSan:null,
            lossPawns:null, mateIn:null, missedMateIn:null, loses:null, wins:null,
        };
        if (!facts.topChoice) facts.bestSan = sanOf(Chess, fen, best?.move);
        if (played?.mate < 0) facts.mateIn = -played.mate;
        else if (best?.mate > 0 && !(played?.mate > 0)) facts.missedMateIn = best.mate;
        if (Number.isFinite(best?.score) && Number.isFinite(played?.score)) {
            facts.lossPawns = Math.max(0, best.score-played.score)/100;
        }

        // Replay the engine's line after the player's move and total the captures. If the
        // line stops in the middle of an exchange, follow it a little further so a capture
        // isn't reported without its recapture.
        const line = played?.pv?.[0] === uci(move) ? played.pv : [uci(move)];
        const board = new Chess(fen), player = board.turn(), captures = [];
        for (let ply = 0; ply < line.length; ply++) {
            const m = board.move(object(line[ply]));
            if (!m) break;
            if (m.captured) captures.push({mine:m.color === player, piece:m.captured, san:m.san, square:m.to, ply});
            if (ply+1 >= LOOKAHEAD && !(m.captured && ply+1 < LOOKAHEAD+2)) break;
        }
        const total = mine => captures.filter(c => c.mine === mine).reduce((sum, c) => sum+VALUE[c.piece], 0);
        const net = total(true)-total(false);
        // Name a piece only if it accounts for most of the material that is really gone: a
        // queen traded for a queen is not "lost", and a lone pawn is not the story when two
        // pawns' worth goes. Otherwise report the material.
        const named = (mine, amount) => captures.filter(c => c.mine === mine && c.piece !== 'p'
            && VALUE[c.piece] <= amount+1 && VALUE[c.piece]*2 > amount) // +1: a pawn grabbed on the way
            .sort((a, b) => VALUE[b.piece]-VALUE[a.piece] || a.ply-b.ply)[0];
        const outcome = (mine, amount) => {
            const c = named(mine, amount);
            return c ? {piece:NAME[c.piece], san:c.san, square:c.square, ply:c.ply, moves:movesUntil(c.ply), material:amount}
                : {piece:null, material:amount};
        };
        if (net <= -2) facts.loses = outcome(false, -net);
        else if (net >= 2) facts.wins = outcome(true, net);
        // When the evaluation drops much further than the material, the material count is
        // not the real story (the position is collapsing), so leave it out.
        if (facts.loses && !facts.loses.piece && facts.lossPawns > facts.loses.material+1.5) facts.loses = null;
        return facts;
    }

    const plural = (n, word) => n+' '+word+(n === 1 ? '' : 's');

    // What the coach tells the player about a mistake, in the second person. reply: the
    // opponent's actual answer (chess.js verbose move), once it has been played.
    function coachText(f, reply = null) {
        let text;
        if (f.loses?.piece && f.loses.ply === 1 && reply && !f.mateIn) {
            text = reply.to === f.loses.square && reply.captured
                ? f.san+' left your '+f.loses.piece+' hanging, and '+reply.san+' took it.'
                : f.san+' left your '+f.loses.piece+' hanging to '+f.loses.san+', but your opponent missed it.';
        }
        else if (f.mateIn) text = f.san+' allows checkmate in '+plural(f.mateIn, 'move')+'.';
        else if (f.missedMateIn) text = f.san+' misses checkmate in '+plural(f.missedMateIn, 'move')+'.';
        else if (f.loses?.piece && f.loses.ply === 1) text = f.san+' leaves your '+f.loses.piece+' hanging: '+f.loses.san+' takes it.';
        else if (f.loses && !f.loses.piece) text = f.san+' loses about '+f.loses.material+' pawns’ worth of material.';
        else if (f.loses) text = f.san+' loses your '+f.loses.piece+' within '+plural(f.loses.moves, 'move')
            +' ('+f.loses.san+').';
        else if (f.lossPawns) text = f.san+' gives up about '+f.lossPawns.toFixed(1)+' pawns of evaluation.';
        else text = f.san+' weakens your position.';
        return text+(f.bestSan ? ' Better was '+f.bestSan+'.' : '');
    }

    // The same facts in the player's own voice, for the dialogue model's prompt.
    // reply: the opponent's actual next move (chess.js verbose move), if it has been played.
    function promptFacts(f, reply = null) {
        const lines = [{
            'big blunder':'My move was a big blunder.',
            blunder:'My move was a mistake.',
            'good move':f.topChoice ? 'My move was the best move on the board.' : 'My move was a strong move.',
            move:'My move was okay, nothing special.',
        }[f.verdict] || 'My move was okay.'];
        if (f.mateIn) lines.push('It lets you checkmate me in '+plural(f.mateIn, 'move')+'.');
        if (f.missedMateIn) lines.push('I missed a checkmate in '+plural(f.missedMateIn, 'move')+'.');
        if (f.loses && !f.loses.piece) {
            lines.push('It loses me about '+f.loses.material+' pawns’ worth of material.');
        } else if (f.loses?.ply === 1 && reply) {
            lines.push(reply.san === f.loses.san
                ? 'It left my '+f.loses.piece+' hanging and you took it with '+f.loses.san+'.'
                : 'It left my '+f.loses.piece+' hanging to '+f.loses.san+', but you missed it.');
        } else if (f.loses?.ply === 1) {
            lines.push('It leaves my '+f.loses.piece+' hanging: '+f.loses.san+' takes it.');
        } else if (f.loses) {
            lines.push('It loses my '+f.loses.piece+' within '+plural(f.loses.moves, 'move')+'.');
        }
        if (f.wins && !f.wins.piece) lines.push('It wins me about '+f.wins.material+' pawns’ worth of material.');
        else if (f.wins?.ply === 0) lines.push('It wins your '+f.wins.piece+'.');
        else if (f.wins) lines.push('It wins your '+f.wins.piece+' within '+plural(f.wins.moves, 'move')+'.');
        if (f.bestSan && (f.verdict === 'blunder' || f.verdict === 'big blunder')) lines.push('Better was '+f.bestSan+'.');
        return lines.join(' ');
    }

    // Words worth mentioning in a reply about these facts.
    function keywords(f) {
        return [f.loses?.piece, f.wins?.piece, f.mateIn || f.missedMateIn ? 'mate' : null].filter(Boolean);
    }

    return {analyse, coachText, promptFacts, keywords};
})();
if (typeof module !== 'undefined') module.exports = insight;

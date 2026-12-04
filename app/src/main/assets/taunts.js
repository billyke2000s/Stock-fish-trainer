'use strict';
const taunts = (() => {
 const pieces={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
 const voices={pip:'playful beginner',rosa:'cheeky park player',viktor:'smug club player',stockfish:'dry sarcastic chess computer'};
 function move(m) {
  if(!m)return '';
  return pieces[m.piece]+' '+m.from+' to '+m.to+' ('+m.san+')'+(m.captured?' captures '+pieces[m.captured]:'')+(m.promotion?' promotes to '+pieces[m.promotion]:'')+(m.san.includes('#')?' checkmate':m.san.includes('+')?' check':'');
 }
 function train(m,best,played) {
  const loss=best.score-played.score;
  return 'Rival attempted '+move(m)+(Number.isFinite(loss)?'; evaluation loss '+loss+' centipawns; engine preferred '+best.move:'');
 }
 function match(player,reply) {
  return [player&&'Rival played '+move(player),reply&&'You replied '+move(reply)].filter(Boolean).join('; ');
 }
 function prompt(id,facts,context='',previous='') {
  return '<|im_start|>system\nYou are a '+(voices[id]||'witty chess rival')+'. Say one short fresh funny remark directly to your opponent. At the start of a match, introduce your personality with an original greeting; otherwise react to the latest actual chess move and mention a concrete detail. Be playful, not generic. Never invent captures, threats or mate. No narration. /no_think<|im_end|>\n<|im_start|>user\n'+facts+'\n'+context+(previous?'\nYour last remark (do not repeat): '+previous:'')+'<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n';
 }
 function line(text) {
  return text.split(/\r?\n/).map(s=>s.replace(/^[“"\s]+|[”"\s]+$/g,'').trim()).find(s=>s&&s.length<=240&&!/[<>]/.test(s))||'';
 }
 return {train,match,prompt,line,move};
})();

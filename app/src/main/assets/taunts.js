'use strict';
const taunts = (() => {
 const voices={pip:'a playful nervous beginner',rosa:'a cheeky park player',viktor:'a smug sarcastic club player',stockfish:'a dry sarcastic computer'};
 function classify(best,played) {
  if(!Number.isFinite(best?.score)||!Number.isFinite(played?.score))return '';
  const loss=Math.max(0,best.score-played.score);
  if(loss>=300)return 'big blunder';
  if(loss>=100)return 'blunder';
  if(loss<=30)return 'good move';
  return '';
 }
 function train(m,best,played){return classify(best,played);}
 function prompt(id,event,unused='',previous='') {
  const task=event==='greeting'?'Invent a fresh opening challenge.':event==='big blunder'?'Mock the opponent for a huge mistake. Do not praise them.':event==='blunder'?'Tease the opponent for a bad mistake. Do not praise them.':event==='good move'?'Give grudging credit with a witty competitive jab.':event==='win'?'Celebrate beating the opponent with a witty jab.':event==='loss'?'React to losing in character.':'React to a draw in character.';
  return '<|im_start|>system\nYou are '+(voices[id]||'a witty rival')+'. Write one original short spoken line, not chess analysis. No board details, no move suggestions, no invented facts. Avoid generic praise. /no_think<|im_end|>\n<|im_start|>user\n'+task+(previous?' Do not repeat: '+previous:'')+'<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n';
 }
 function line(text,previous='') {
  const value=text.split(/\r?\n/).map(s=>s.replace(/^[“"\s]+|[”"\s]+$/g,'').trim()).find(s=>s&&s.length<=240&&!/[<>]/.test(s))||'';
  return value.toLowerCase()===previous.toLowerCase()?'':value;
 }
 return {classify,train,prompt,line};
})();

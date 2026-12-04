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
 function prompt(id,event,offensive=false,previous='',family='gemma') {
  const task=event==='greeting'?'Invent a fresh opening challenge.':event==='big blunder'?'Mock the opponent for a huge mistake. Do not praise them.':event==='blunder'?'Tease the opponent for a bad mistake. Do not praise them.':event==='good move'?'Give grudging credit with a witty competitive jab.':event==='win'?'Celebrate beating the opponent with a witty jab.':event==='loss'?'React to losing in character.':'React to a draw in character.';
  const instruction='Roleplay as '+(voices[id]||'a witty rival')+'. Speak directly to the other player. '+task+' One short spoken sentence, no narration, no chess analysis, no quotes or markdown. Be original and playful.'+(offensive?' Use outrageous adult pub-style trash talk, profanity, absurd crude comparisons and irreverent dark humour. Roast the opponent or their play, not protected traits. Keep it fictional and non-threatening.':' Keep it clean and lighthearted.')+(previous?' Do not repeat this previous remark: '+previous:''); return family==='llama'?'<|begin_of_text|><|start_header_id|>user<|end_header_id|>\n\n'+instruction+'<|eot_id|><|start_header_id|>assistant<|end_header_id|>\n\n':'<bos><start_of_turn>user\n'+instruction+'<end_of_turn>\n<start_of_turn>model\n';
 }
 function line(text,previous='') {
  const value=text.split(/\r?\n/).map(s=>s.replace(/^[“"\s]+|[”"\s]+$/g,'').trim()).find(s=>s&&s.length<=240&&!/[<>]/.test(s))||'';
  return value.toLowerCase()===previous.toLowerCase()?'':value;
 }
 return {classify,train,prompt,line};
})();

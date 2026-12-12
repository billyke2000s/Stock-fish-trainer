'use strict';
const taunts = (() => {
 const voices={pip:'a playful nervous beginner',rosa:'a cheeky park player',viktor:'a smug sarcastic club player',stockfish:'a dry sarcastic computer'};
 function classify(best,played) {
  if(!Number.isFinite(best?.score)||!Number.isFinite(played?.score))return 'move';
  const loss=Math.max(0,best.score-played.score);
  if(loss>=300)return 'big blunder';
  if(loss>=100)return 'blunder';
  if(loss<=30)return 'good move';
  return 'move';
 }
 const tasks = {
  greeting: 'Challenge me to a game of chess.',
  'big blunder': 'Roast me for a major chess blunder.',
  blunder: 'Tease me for a chess mistake.',
  'good move': 'Give my strong chess move some grudging credit.',
  move: 'React to my playable chess move with a dry joke.',
  win: 'Celebrate beating me at chess.',
  loss: 'Grudgingly congratulate me on beating you at chess.',
  draw: 'React to our chess game ending in a draw.'
 };
 function prompt(id,event,offensive=false,previous='',move='') {
  const instruction='You are my chess opponent, '+(voices[id]||'a witty rival')+'. '
   +(move?'I just played '+move+'. ':'')+tasks[event]+' Say one short line directly to me. '
   +(offensive?'Use crude pub-style trash talk about the move. Keep it non-threatening.':'Keep it clean and playful.')
   +(previous?' Your last line was "'+previous+'". Say something different.':'');
  return '<bos><start_of_turn>user\n'+instruction+'<end_of_turn>\n<start_of_turn>model\n';
 }
 function fallback(event,move) {
  switch (event) {
   case 'big blunder': return move+'? Even my pawns saw that coming.';
   case 'blunder': return move+'? You’re making my job easy.';
   case 'good move': return move+' was good. There, I said it.';
   case 'move': return move+'? Let’s see where that gets you.';
   case 'win': return 'Good game. I’ll try to look surprised.';
   case 'loss': return 'Fine, you got me. Good game.';
   case 'draw': return 'A draw. We’ll have to settle this another time.';
   default: return 'Your move. Give me something to worry about.';
  }
 }
 function line(text,previous='') {
  const value=text.split(/\r?\n/).map(s=>s.replace(/^[“"\s]+|[”"\s]+$/g,'').trim()).find(s=>s&&s.length<=240&&!/[<>]/.test(s))||'';
  return value.toLowerCase()===previous.toLowerCase()?'':value;
 }
 return {classify,prompt,line,fallback};
})();
